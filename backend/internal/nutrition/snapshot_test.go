package nutrition

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"
)

type memSnap struct {
	search map[string][]Candidate
	at     map[string]time.Time
	foods  map[int64]Food
}

func newMemSnap() *memSnap {
	return &memSnap{search: map[string][]Candidate{}, at: map[string]time.Time{}, foods: map[int64]Food{}}
}
func (m *memSnap) GetSearch(_ context.Context, k string) ([]Candidate, time.Time, bool, error) {
	c, ok := m.search[k]
	return c, m.at[k], ok, nil
}
func (m *memSnap) PutSearch(_ context.Context, k string, c []Candidate, at time.Time) error {
	m.search[k], m.at[k] = c, at
	return nil
}
func (m *memSnap) GetFood(_ context.Context, id int64) (Food, bool, error) {
	f, ok := m.foods[id]
	return f, ok, nil
}
func (m *memSnap) PutFood(_ context.Context, f Food) error { m.foods[f.FDCID] = f; return nil }

// When USDA answers, a copy is saved; when USDA fails temporarily, the copy is returned and marked.
func TestSnapshotFallback(t *testing.T) {
	var down atomic.Bool
	var status atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if down.Load() {
			w.WriteHeader(int(status.Load()))
			return
		}
		if r.URL.Path == "/foods/search" {
			_, _ = w.Write([]byte(searchJSON))
		} else {
			_, _ = w.Write([]byte(detailJSON))
		}
	}))
	defer srv.Close()
	snap := newMemSnap()
	c := New("test-key").WithSnapshot(snap)
	c.BaseURL = srv.URL
	ctx := context.Background()

	live, err := c.Search(ctx, "Boiled  Eggs", "cooked", 10)
	if err != nil || live[0].SavedAt != "" {
		t.Fatalf("live search: %v %+v", err, live)
	}
	if _, err := c.Food(ctx, 3); err != nil {
		t.Fatal(err)
	}

	down.Store(true)
	status.Store(503)
	got, err := c.Search(ctx, "boiled eggs", "cooked", 10)
	if err != nil || len(got) != len(live) || got[0].FDCID != live[0].FDCID || got[0].SavedAt == "" {
		t.Fatalf("fallback search: %v %+v", err, got)
	}
	// USDA /food fails: first use that record's own data from search results still in memory.
	c.foods = nil
	f, err := c.Food(ctx, 3)
	if err != nil || f.Saved || f.Per100g[Kcal] != 150 || f.Source != "USDA FoodData Central" {
		t.Fatalf("search-copy food: %v %+v", err, f)
	}
	c.foods, c.found = nil, nil // drop the in-memory cache to force reading the copy
	f, err = c.Food(ctx, 3)
	if err != nil || !f.Saved || f.Per100g[Kcal] != 150 {
		t.Fatalf("fallback food: %v %+v", err, f)
	}
	if _, err := c.Search(ctx, "never searched", "", 10); !errors.Is(err, ErrUpstream) {
		t.Fatalf("no copy should return the USDA error, got %v", err)
	}
	status.Store(404) // not on USDA: never use the copy
	c.foods, c.found = nil, nil
	if _, err := c.Food(ctx, 3); !errors.Is(err, ErrNotFound) {
		t.Fatalf("not found must not use the copy: %v", err)
	}
}
