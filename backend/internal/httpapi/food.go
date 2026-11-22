package httpapi

import (
	"context"
	"net/http"
	"time"

	"github.com/smartlife-lab/mimi/backend/internal/food"
)

// FoodData: feedback xác nhận/sửa kết quả quét (Stage 9) và profile cho gợi ý bữa ăn (Stage 10).
type FoodData interface {
	PutFoodFeedback(ctx context.Context, uid string, f food.Feedback) error
	FoodProfile(ctx context.Context, uid string) (food.Profile, error)
	PutFoodProfile(ctx context.Context, uid string, p food.Profile) error
}

// PUT /food/feedback/{scanId} — ghi đè theo scanId (bấm lại không tạo bản trùng).
func (s *Server) putFoodFeedback(w http.ResponseWriter, r *http.Request) {
	var f food.Feedback
	if err := decodeJSON(w, r, &f, 16<<10); err != nil {
		s.writeError(w, r, err)
		return
	}
	f.ScanID = r.PathValue("scanId")
	f, err := f.Clean(time.Now())
	if err != nil {
		s.writeError(w, r, err)
		return
	}
	err = s.food.PutFoodFeedback(r.Context(), principalFrom(r.Context()).UID, f)
	s.reply(w, r, http.StatusOK, f, err)
}

// GET /food/profile
func (s *Server) getFoodProfile(w http.ResponseWriter, r *http.Request) {
	p, err := s.food.FoodProfile(r.Context(), principalFrom(r.Context()).UID)
	s.reply(w, r, http.StatusOK, p, err)
}

// PUT /food/profile
func (s *Server) putFoodProfile(w http.ResponseWriter, r *http.Request) {
	var p food.Profile
	if err := decodeJSON(w, r, &p, 8<<10); err != nil {
		s.writeError(w, r, err)
		return
	}
	p = p.Clean(time.Now())
	err := s.food.PutFoodProfile(r.Context(), principalFrom(r.Context()).UID, p)
	s.reply(w, r, http.StatusOK, p, err)
}
