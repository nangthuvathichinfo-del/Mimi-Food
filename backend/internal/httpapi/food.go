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
	FoodDevices(ctx context.Context, uid string) ([]food.Device, error)
	PutFoodDevice(ctx context.Context, uid string, d food.Device) error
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

// GET /food/devices — các thiết bị của người dùng và khả năng chạy Gemini Nano.
func (s *Server) getFoodDevices(w http.ResponseWriter, r *http.Request) {
	ds, err := s.food.FoodDevices(r.Context(), principalFrom(r.Context()).UID)
	s.reply(w, r, http.StatusOK, map[string]any{"devices": ds}, err)
}

// PUT /food/devices/{deviceId} — ghi đè hồ sơ một thiết bị (sau mỗi lần kiểm tra hoặc quét trên máy).
func (s *Server) putFoodDevice(w http.ResponseWriter, r *http.Request) {
	var d food.Device
	if err := decodeJSON(w, r, &d, 8<<10); err != nil {
		s.writeError(w, r, err)
		return
	}
	d.ID = r.PathValue("deviceId")
	d, err := d.Clean(time.Now())
	if err != nil {
		s.writeError(w, r, err)
		return
	}
	err = s.food.PutFoodDevice(r.Context(), principalFrom(r.Context()).UID, d)
	s.reply(w, r, http.StatusOK, d, err)
}
