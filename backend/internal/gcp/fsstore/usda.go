package fsstore

import (
	"context"
	"encoding/json"
	"strconv"
	"time"

	"cloud.google.com/go/firestore"

	"github.com/smartlife-lab/mimi/backend/internal/nutrition"
)

var _ nutrition.Snapshot = (*Store)(nil)

// Bản sao kết quả USDA FoodData Central (usda_cache/{s_<khóa tìm> | f_<fdcId>}), dùng khi USDA lỗi tạm thời.
// Lưu dạng JSON nguyên văn để không đổi số liệu; chỉ máy chủ đọc/ghi (rules chặn client).
func (s *Store) usda(id string) *firestore.DocumentRef { return s.c.Collection("usda_cache").Doc(id) }

type usdaDoc struct {
	JSON    string    `firestore:"json"`
	SavedAt time.Time `firestore:"saved_at"`
}

func (s *Store) getUSDA(ctx context.Context, id string, dst any) (time.Time, bool, error) {
	snap, err := s.usda(id).Get(ctx)
	if isNotFound(err) {
		return time.Time{}, false, nil
	}
	if err != nil {
		return time.Time{}, false, err
	}
	var d usdaDoc
	if err := snap.DataTo(&d); err != nil {
		return time.Time{}, false, err
	}
	if err := json.Unmarshal([]byte(d.JSON), dst); err != nil {
		return time.Time{}, false, err
	}
	return d.SavedAt, true, nil
}

func (s *Store) putUSDA(ctx context.Context, id string, v any, at time.Time) error {
	b, err := json.Marshal(v)
	if err != nil {
		return err
	}
	_, err = s.usda(id).Set(ctx, usdaDoc{JSON: string(b), SavedAt: at})
	return err
}

func (s *Store) GetSearch(ctx context.Context, key string) ([]nutrition.Candidate, time.Time, bool, error) {
	var c []nutrition.Candidate
	at, ok, err := s.getUSDA(ctx, "s_"+key, &c)
	return c, at, ok, err
}

func (s *Store) PutSearch(ctx context.Context, key string, c []nutrition.Candidate, at time.Time) error {
	return s.putUSDA(ctx, "s_"+key, c, at)
}

func (s *Store) GetFood(ctx context.Context, id int64) (nutrition.Food, bool, error) {
	var f nutrition.Food
	_, ok, err := s.getUSDA(ctx, "f_"+strconv.FormatInt(id, 10), &f)
	return f, ok, err
}

func (s *Store) PutFood(ctx context.Context, f nutrition.Food) error {
	return s.putUSDA(ctx, "f_"+strconv.FormatInt(f.FDCID, 10), f, f.RetrievedAt)
}
