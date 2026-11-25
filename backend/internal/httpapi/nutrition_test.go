package httpapi

import (
	"context"
	"io"
	"log/slog"
	"strings"
	"testing"

	"github.com/smartlife-lab/mimi/backend/internal/authz"
	"github.com/smartlife-lab/mimi/backend/internal/nutrition"
	"github.com/smartlife-lab/mimi/backend/internal/plan"
	"github.com/smartlife-lab/mimi/backend/internal/spending"
	"github.com/smartlife-lab/mimi/backend/internal/user"
)

// Số liệu tự dựng để kiểm đường đi HTTP, không phải số liệu USDA.
type fakeNutrition struct{ err error }

func (f fakeNutrition) Search(_ context.Context, q, prep string, _ int) ([]nutrition.Candidate, error) {
	return []nutrition.Candidate{{FDCID: 3, Description: "Egg, cooked", DataType: "Foundation", Per100g: nutrition.Per100g{nutrition.Kcal: 150}, Missing: []nutrition.Key{}}}, f.err
}

func (f fakeNutrition) Food(_ context.Context, id int64) (nutrition.Food, error) {
	if f.err != nil {
		return nutrition.Food{}, f.err
	}
	if id != 3 {
		return nutrition.Food{}, nutrition.ErrNotFound
	}
	return nutrition.Food{FDCID: 3, Description: "Egg, cooked", DataType: "Foundation",
		Per100g: nutrition.Per100g{nutrition.Kcal: 150, nutrition.Protein: 13, nutrition.Fat: 11, nutrition.Carbs: 1}}, nil
}

func newNutritionServer(t *testing.T, n Nutrition) *Server {
	t.Helper()
	s, err := New(Deps{
		Log:        slog.New(slog.NewTextHandler(io.Discard, nil)),
		Tokens:     fakeTokens{"owner-tok": "u1"},
		AppCheck:   fakeAppCheck{},
		Principals: fakePrincipals{"u1": {UID: "u1", Role: authz.RoleOwner}},
		Profiles:   fakeProfiles{}, Receipts: &fakeReceipts{}, Items: fakeItems{}, Ready: fakeReady{},
		Home: fakeHome{}, Spending: spending.New(fakeSpendingStore{}), Settings: user.NewSettingsService(fakeSettingsStore{}, nil),
		Plan: plan.New(&fakePlanStore{}, fakePlanItems{}, nil), Notes: fakeNotes{},
		Nutrition: n,
	})
	if err != nil {
		t.Fatal(err)
	}
	return s
}

func TestNutritionRoutes(t *testing.T) {
	h := newNutritionServer(t, fakeNutrition{}).Handler()

	if rec, _ := do(h, "GET", "/api/nutrition/search?q=egg", "", ""); rec.Code != 401 {
		t.Fatalf("must require sign-in, got %d", rec.Code)
	}
	rec, out := do(h, "GET", "/api/nutrition/search?q=boiled+egg&prep=cooked", "owner-tok", "")
	if rec.Code != 200 || out["prep"] != "cooked" || len(out["candidates"].([]any)) != 1 {
		t.Fatalf("%d %s", rec.Code, rec.Body)
	}
	if rec, _ := do(h, "GET", "/api/nutrition/search?q=", "owner-tok", ""); rec.Code != 422 {
		t.Fatalf("empty query: %d", rec.Code)
	}
	if rec, _ := do(h, "GET", "/api/nutrition/food/99", "owner-tok", ""); rec.Code != 404 {
		t.Fatalf("unknown fdc: %d", rec.Code)
	}
	if rec, _ := do(h, "GET", "/api/nutrition/food/abc", "owner-tok", ""); rec.Code != 422 {
		t.Fatalf("bad id: %d", rec.Code)
	}

	rec, out = do(h, "POST", "/api/nutrition/calculate", "owner-tok",
		`{"servings":1,"lines":[{"name":"egg","grams":200,"fdc_id":3},{"name":"butter","grams":5}]}`)
	if rec.Code != 200 {
		t.Fatalf("%d %s", rec.Code, rec.Body)
	}
	res := out["result"].(map[string]any)
	if res["totals"].(map[string]any)["kcal"] != 300.0 {
		t.Fatalf("totals: %s", rec.Body)
	}
	lines := res["lines"].([]any)
	if lines[1].(map[string]any)["match_status"] != "unmatched" || len(res["incomplete"].([]any)) != 4 {
		t.Fatalf("unmatched butter must make totals incomplete: %s", rec.Body)
	}
	// Client không gửi được số liệu dinh dưỡng của riêng mình (trường lạ bị từ chối).
	if rec, _ := do(h, "POST", "/api/nutrition/calculate", "owner-tok", `{"lines":[{"name":"x","grams":1,"per_100g":{"kcal":1}}]}`); rec.Code == 200 {
		t.Fatalf("client-supplied nutrients must be rejected: %s", rec.Body)
	}
	if rec, _ := do(h, "POST", "/api/nutrition/calculate", "owner-tok", `{"lines":[{"name":"x","grams":-1}]}`); rec.Code != 422 {
		t.Fatalf("negative grams: %d", rec.Code)
	}
}

func TestNutritionUpstreamErrorsHideDetails(t *testing.T) {
	h := newNutritionServer(t, fakeNutrition{err: nutrition.ErrBadKey}).Handler()
	rec, _ := do(h, "GET", "/api/nutrition/food/3", "owner-tok", "")
	if rec.Code != 503 || strings.Contains(rec.Body.String(), "key") {
		t.Fatalf("%d %s", rec.Code, rec.Body)
	}
	h = newNutritionServer(t, fakeNutrition{err: nutrition.ErrRateLimited}).Handler()
	if rec, _ := do(h, "GET", "/api/nutrition/search?q=egg", "owner-tok", ""); rec.Code != 429 {
		t.Fatalf("rate limit: %d", rec.Code)
	}
}

func TestNutritionRoutesOffWithoutKey(t *testing.T) {
	h := newAssistantServer(t, nil).Handler()
	if rec, _ := do(h, "GET", "/api/nutrition/search?q=egg", "owner-tok", ""); rec.Code == 200 {
		t.Fatalf("routes must be off without a USDA key")
	}
}

// Checklist bảo mật mục 10 / test 7: tra USDA liên tục bị chặn theo người dùng (khóa USDA dùng chung).
func TestNutritionLookupsRateLimited(t *testing.T) {
	s := newNutritionServer(t, fakeNutrition{})
	s.lookups = newWindowLimiter(3)
	h := s.Handler()
	for i := 0; i < 3; i++ {
		if rec, _ := do(h, "GET", "/api/nutrition/search?q=egg", "owner-tok", ""); rec.Code != 200 {
			t.Fatalf("lookup %d: %d", i, rec.Code)
		}
	}
	if rec, _ := do(h, "GET", "/api/nutrition/food/3", "owner-tok", ""); rec.Code != 429 {
		t.Fatalf("4th lookup in a minute must be limited, got %d %s", rec.Code, rec.Body)
	}
}
