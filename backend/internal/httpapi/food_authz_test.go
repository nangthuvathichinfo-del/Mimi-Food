package httpapi

import (
	"context"
	"io"
	"log/slog"
	"testing"

	"github.com/smartlife-lab/mimi/backend/internal/authz"
	"github.com/smartlife-lab/mimi/backend/internal/food"
	"github.com/smartlife-lab/mimi/backend/internal/plan"
	"github.com/smartlife-lab/mimi/backend/internal/spending"
	"github.com/smartlife-lab/mimi/backend/internal/user"
)

// memFood lưu theo uid, như Firestore users/{uid}/food_*.
type memFood struct {
	devices map[string]map[string]food.Device
}

func (m *memFood) PutFoodFeedback(context.Context, string, food.Feedback) error { return nil }
func (m *memFood) FoodProfile(context.Context, string) (food.Profile, error) {
	return food.Profile{}, nil
}
func (m *memFood) PutFoodProfile(context.Context, string, food.Profile) error { return nil }
func (m *memFood) FoodDevices(_ context.Context, uid string) ([]food.Device, error) {
	out := []food.Device{}
	for _, d := range m.devices[uid] {
		out = append(out, d)
	}
	return out, nil
}
func (m *memFood) PutFoodDevice(_ context.Context, uid string, d food.Device) error {
	if m.devices[uid] == nil {
		m.devices[uid] = map[string]food.Device{}
	}
	m.devices[uid][d.ID] = d
	return nil
}

// Checklist bảo mật test 1 (IDOR): người B dùng đúng id thiết bị của người A cũng không đọc hay ghi
// được hồ sơ của A; mọi dữ liệu Food nằm dưới uid lấy từ token, không lấy từ URL.
func TestFoodDevicesScopedToCaller(t *testing.T) {
	store := &memFood{devices: map[string]map[string]food.Device{}}
	s, err := New(Deps{
		Log:        slog.New(slog.NewTextHandler(io.Discard, nil)),
		Tokens:     fakeTokens{"a-tok": "uA", "b-tok": "uB"},
		AppCheck:   fakeAppCheck{},
		Principals: fakePrincipals{"uA": {UID: "uA", Role: authz.RoleOwner}, "uB": {UID: "uB", Role: authz.RoleOwner}},
		Profiles:   fakeProfiles{}, Receipts: &fakeReceipts{}, Items: fakeItems{}, Ready: fakeReady{},
		Home: fakeHome{}, Spending: spending.New(fakeSpendingStore{}), Settings: user.NewSettingsService(fakeSettingsStore{}, nil),
		Plan: plan.New(&fakePlanStore{}, fakePlanItems{}, nil), Notes: fakeNotes{},
		Food: store,
	})
	if err != nil {
		t.Fatal(err)
	}
	h := s.Handler()
	if rec, _ := do(h, "PUT", "/api/food/devices/web-a1", "a-tok", `{"label":"A's Chrome","platform":"web","nano":"available"}`); rec.Code != 200 {
		t.Fatalf("A put: %d %s", rec.Code, rec.Body)
	}
	if rec, out := do(h, "GET", "/api/food/devices", "b-tok", ""); rec.Code != 200 || len(out["devices"].([]any)) != 0 {
		t.Fatalf("B must not see A's devices: %d %s", rec.Code, rec.Body)
	}
	// B ghi cùng id: chỉ tạo bản của B, bản của A không đổi.
	if rec, _ := do(h, "PUT", "/api/food/devices/web-a1", "b-tok", `{"label":"overwrite","platform":"web","nano":"unavailable"}`); rec.Code != 200 {
		t.Fatalf("B put: %d", rec.Code)
	}
	if got := store.devices["uA"]["web-a1"]; got.Label != "A's Chrome" || got.Nano != "available" {
		t.Fatalf("A's device changed by B: %+v", got)
	}
	if rec, _ := do(h, "GET", "/api/food/devices", "", ""); rec.Code != 401 {
		t.Fatalf("no token must be rejected, got %d", rec.Code)
	}
}
