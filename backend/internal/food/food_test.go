package food

import (
	"testing"
	"time"
)

func TestFeedbackClean(t *testing.T) {
	now := time.Date(2026, 11, 23, 1, 0, 0, 0, time.UTC)
	f, err := Feedback{ScanID: "abc-1", Verdict: "edited", Prediction: Dish{Name: "  Burrito ", Ingredients: []string{"rice", "Rice", ""}},
		Correction: Dish{Name: "Chicken Burrito"}, InferenceSource: "weird", Platform: "ios"}.Clean(now)
	if err != nil {
		t.Fatal(err)
	}
	if f.Prediction.Name != "Burrito" || len(f.Prediction.Ingredients) != 1 || f.InferenceSource != "unknown" || f.Platform != "web" || !f.CreatedAt.Equal(now) {
		t.Fatalf("%+v", f)
	}
	if _, err := (Feedback{ScanID: "a/b", Verdict: "correct"}).Clean(now); err == nil {
		t.Fatal("scan id with slash must be rejected")
	}
	if _, err := (Feedback{ScanID: "a", Verdict: "maybe"}).Clean(now); err == nil {
		t.Fatal("bad verdict must be rejected")
	}
}

func TestProfileClean(t *testing.T) {
	p := Profile{Goal: " high   protein ", Avoid: []string{"peanuts", "Peanuts", "shellfish"}}.Clean(time.Now())
	if p.Goal != "high protein" || len(p.Avoid) != 2 || p.Preferences == nil {
		t.Fatalf("%+v", p)
	}
}
