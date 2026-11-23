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

func TestDeviceClean(t *testing.T) {
	now := time.Date(2026, 11, 23, 4, 0, 0, 0, time.UTC)
	if _, err := (Device{ID: "a/b"}).Clean(now); err == nil {
		t.Fatal("slash in id must be rejected")
	}
	d, err := (Device{ID: "dev-1", Nano: "weird", Platform: "ios", OnDeviceMs: []int{-1, 1, 2, 3, 4, 5, 6, 900000}}).Clean(now)
	if err != nil {
		t.Fatal(err)
	}
	if d.Nano != "unknown" || d.Platform != "web" {
		t.Fatalf("enums: %+v", d)
	}
	if len(d.OnDeviceMs) != 5 || d.OnDeviceMs[0] != 2 || d.OnDeviceMs[4] != 6 {
		t.Fatalf("on_device_ms: %v", d.OnDeviceMs)
	}
	if !d.CheckedAt.Equal(now) {
		t.Fatalf("checked_at: %v", d.CheckedAt)
	}
}
