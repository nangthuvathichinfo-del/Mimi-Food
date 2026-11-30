package nutrition

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

// Test data is HAND-MADE JSON following the FDC structure to test the logic, not real USDA numbers.

const searchJSON = `{"foods":[
 {"fdcId":1,"description":"Egg, whole, raw, fresh","dataType":"SR Legacy","foodNutrients":[
   {"nutrientId":1008,"nutrientName":"Energy","unitName":"KCAL","value":140},
   {"nutrientId":1003,"nutrientName":"Protein","unitName":"G","value":12},
   {"nutrientId":1004,"nutrientName":"Total lipid (fat)","unitName":"G","value":10},
   {"nutrientId":1005,"nutrientName":"Carbohydrate, by difference","unitName":"G","value":1}]},
 {"fdcId":2,"description":"EGG BITES","dataType":"Branded","brandOwner":"Acme","foodNutrients":[
   {"nutrientId":1008,"nutrientName":"Energy","unitName":"KCAL","value":200}]},
 {"fdcId":3,"description":"Egg, whole, cooked, hard-boiled","dataType":"Foundation","foodNutrients":[
   {"nutrientId":1062,"nutrientName":"Energy","unitName":"kJ","value":600},
   {"nutrientId":2047,"nutrientName":"Energy (Atwater General Factors)","unitName":"KCAL","value":150},
   {"nutrientId":1003,"nutrientName":"Protein","unitName":"G","value":13},
   {"nutrientId":1004,"nutrientName":"Total lipid (fat)","unitName":"G","value":11},
   {"nutrientId":1005,"nutrientName":"Carbohydrate, by difference","unitName":"G","value":1}]}
]}`

const detailJSON = `{"fdcId":3,"description":"Egg, whole, cooked, hard-boiled","dataType":"Foundation","foodNutrients":[
 {"nutrient":{"id":1062,"name":"Energy","unitName":"kJ"},"amount":600},
 {"nutrient":{"id":2047,"name":"Energy (Atwater General Factors)","unitName":"kcal"},"amount":150},
 {"nutrient":{"id":1003,"name":"Protein","unitName":"g"},"amount":13},
 {"nutrient":{"id":1004,"name":"Total lipid (fat)","unitName":"g"},"amount":11},
 {"nutrient":{"id":1005,"name":"Carbohydrate, by difference","unitName":"mg"},"amount":1000}
]}`

func fakeFDC(t *testing.T, status int, body string, hits *int32) *Client {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if hits != nil {
			atomic.AddInt32(hits, 1)
		}
		if r.Header.Get("X-Api-Key") != "test-key" {
			t.Errorf("missing X-Api-Key header")
		}
		if strings.Contains(r.URL.RawQuery, "api_key") {
			t.Errorf("key must not be in the URL")
		}
		w.WriteHeader(status)
		_, _ = w.Write([]byte(body))
	}))
	t.Cleanup(srv.Close)
	c := New("test-key")
	c.BaseURL = srv.URL
	return c
}

func TestNewWithoutKeyIsDisabled(t *testing.T) {
	if New("  ") != nil {
		t.Fatal("empty key must disable the client")
	}
}

func TestSearchRanksTrustedAndPreparation(t *testing.T) {
	c := fakeFDC(t, 200, searchJSON, nil)
	got, err := c.Search(context.Background(), "boiled eggs", "cooked", 10)
	if err != nil {
		t.Fatal(err)
	}
	if got[0].FDCID != 3 {
		t.Fatalf("want Foundation cooked egg first, got %+v", got[0])
	}
	if got[len(got)-1].DataType != "Branded" {
		t.Fatalf("branded should rank last: %+v", got)
	}
	// kJ never becomes kcal; use Atwater General and record the source.
	if got[0].Per100g[Kcal] != 150 || got[0].EnergyFrom == nil || got[0].EnergyFrom.NutrientID != NutrientEnergyAtwaterG {
		t.Fatalf("energy: %+v %+v", got[0].Per100g, got[0].EnergyFrom)
	}
	// Record missing a nutrient: report it as missing, never invent 0.
	for _, c := range got {
		if c.FDCID == 2 {
			if _, ok := c.Per100g[Protein]; ok || len(c.Missing) != 3 {
				t.Fatalf("branded missing nutrients: %+v", c)
			}
		}
	}
	raw, _ := fakeFDC(t, 200, searchJSON, nil).Search(context.Background(), "egg", "raw", 10)
	if raw[0].FDCID != 1 {
		t.Fatalf("raw should prefer raw egg, got %d", raw[0].FDCID)
	}
}

func TestFoodDetailUnitsAndCache(t *testing.T) {
	var hits int32
	c := fakeFDC(t, 200, detailJSON, &hits)
	f, err := c.Food(context.Background(), 3)
	if err != nil {
		t.Fatal(err)
	}
	if f.Per100g[Kcal] != 150 || f.Per100g[Protein] != 13 || f.Per100g[Fat] != 11 {
		t.Fatalf("per100g: %+v", f.Per100g)
	}
	if _, ok := f.Per100g[Carbs]; ok {
		t.Fatal("carbs in mg must be rejected (wrong unit), not converted silently")
	}
	if len(f.Missing) != 1 || f.Missing[0] != Carbs {
		t.Fatalf("missing: %v", f.Missing)
	}
	if _, err := c.Food(context.Background(), 3); err != nil {
		t.Fatal(err)
	}
	if hits != 1 {
		t.Fatalf("second read should hit cache, upstream hits=%d", hits)
	}
	now := time.Now().Add(8 * 24 * time.Hour)
	c.now = func() time.Time { return now }
	_, _ = c.Food(context.Background(), 3)
	if hits != 2 {
		t.Fatalf("expired cache should refetch, hits=%d", hits)
	}
}

func TestUpstreamErrors(t *testing.T) {
	for _, tc := range []struct {
		status int
		want   error
	}{{404, ErrNotFound}, {429, ErrRateLimited}, {403, ErrBadKey}, {401, ErrBadKey}, {500, ErrUpstream}} {
		_, err := fakeFDC(t, tc.status, `{}`, nil).Food(context.Background(), 9)
		if !errors.Is(err, tc.want) {
			t.Errorf("status %d: got %v want %v", tc.status, err, tc.want)
		}
	}
	if _, err := fakeFDC(t, 200, `not json`, nil).Food(context.Background(), 9); !errors.Is(err, ErrUpstream) {
		t.Errorf("bad json: %v", err)
	}
}

func TestCalculate(t *testing.T) {
	egg := Per100g{Kcal: 150, Protein: 13, Fat: 11, Carbs: 1}
	bread := Per100g{Kcal: 250, Protein: 10, Carbs: 45} // no fat
	r := Calculate([]Line{
		{Name: "egg", Grams: 100, FDCID: 3, Per100g: egg},
		{Name: "toast", Grams: 60, FDCID: 4, Per100g: bread},
		{Name: "butter", Grams: 5}, // not matched to FDC
	}, 2)
	if r.Totals[Kcal] != 300 || r.Totals[Protein] != 19 || r.Totals[Carbs] != 28 || r.Totals[Fat] != 11 {
		t.Fatalf("totals: %+v", r.Totals)
	}
	if r.PerServing[Kcal] != 150 {
		t.Fatalf("per serving: %+v", r.PerServing)
	}
	if r.Lines[2].MatchStatus != "unmatched" || len(r.Lines[2].Missing) != 4 {
		t.Fatalf("unmatched line: %+v", r.Lines[2])
	}
	if len(r.Incomplete) != 4 { // butter is unmatched, so every nutrient is incomplete
		t.Fatalf("incomplete: %v", r.Incomplete)
	}
	// Changing grams recalculates consistently (AC03).
	r2 := Calculate([]Line{{Name: "egg", Grams: 50, FDCID: 3, Per100g: egg}}, 1)
	if r2.Totals[Kcal] != 75 || len(r2.Incomplete) != 0 {
		t.Fatalf("recalc: %+v", r2)
	}
	// No data at all: leave it empty, never write 0.
	r3 := Calculate([]Line{{Name: "sauce", Grams: 15}}, 0)
	if _, ok := r3.Totals[Kcal]; ok || r3.Servings != 1 {
		t.Fatalf("empty: %+v", r3)
	}
}

// Prepared dishes with similar names ("Dirty rice", "Chicken, chicken roll") must not outrank basic ingredients.
func TestRankPrefersPlainIngredient(t *testing.T) {
	cs := []Candidate{
		{FDCID: 1, Description: "Dirty rice", DataType: "Survey (FNDDS)"},
		{FDCID: 2, Description: "Rice, white, long-grain, regular, enriched, cooked", DataType: "SR Legacy"},
		{FDCID: 3, Description: "Chicken, chicken roll, roasted", DataType: "Survey (FNDDS)"},
		{FDCID: 4, Description: "Chicken, broilers or fryers, breast, meat only, cooked, roasted", DataType: "SR Legacy"},
	}
	if got := Rank(append([]Candidate{}, cs[:2]...), "rice", ""); got[0].FDCID != 2 {
		t.Fatalf("rice: want plain cooked rice first, got %+v", got[0])
	}
	if got := Rank(append([]Candidate{}, cs[2:]...), "chicken", ""); got[0].FDCID != 4 {
		t.Fatalf("chicken: want plain chicken first, got %+v", got[0])
	}
}

// Search makes 2 passes (basic, then Survey/Branded) and dedupes; if the second pass fails, basic results are still returned.
func TestSearchTwoPasses(t *testing.T) {
	var hits int32
	c := fakeFDC(t, 200, searchJSON, &hits)
	got, err := c.Search(context.Background(), "egg", "", 10)
	if err != nil {
		t.Fatal(err)
	}
	if hits != 2 || len(got) != 3 {
		t.Fatalf("hits=%d len=%d", hits, len(got))
	}
}

func TestUSDANameRewrite(t *testing.T) {
	for in, want := range map[string]string{"Bun": "rolls hamburger", " burger  bun ": "rolls hamburger", "beef patty": "beef ground patty cooked", "egg": "egg"} {
		if got := usdaName(in); got != want {
			t.Errorf("%q: got %q want %q", in, got, want)
		}
	}
}

func TestRankPenalizesProcessed(t *testing.T) {
	cs := []Candidate{
		{FDCID: 1, Description: "Beef, cured, corned beef, canned", DataType: "SR Legacy"},
		{FDCID: 2, Description: "Beef, ground, 80% lean meat / 20% fat, patty, cooked, broiled", DataType: "SR Legacy"},
	}
	if got := Rank(cs, "beef", "cooked"); got[0].FDCID != 2 {
		t.Fatalf("want fresh beef first, got %+v", got[0])
	}
}
