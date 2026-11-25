package httpapi

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"sync"

	"github.com/smartlife-lab/mimi/backend/internal/apperr"
	"github.com/smartlife-lab/mimi/backend/internal/nutrition"
)

// Nutrition là proxy USDA FoodData Central (#BuildHybridAI 2026). Khóa USDA chỉ ở server.
type Nutrition interface {
	Search(ctx context.Context, query, prep string, pageSize int) ([]nutrition.Candidate, error)
	Food(ctx context.Context, id int64) (nutrition.Food, error)
}

const maxCalcLines = 30

// nutritionErr đổi lỗi USDA sang mã ổn định; không để lộ chi tiết (có thể có URL) ra client.
func nutritionErr(err error) error {
	switch {
	case err == nil:
		return nil
	case errors.Is(err, nutrition.ErrNotFound):
		return apperr.Wrap(apperr.CodeNotFound, "Food not found in USDA FoodData Central.", err)
	case errors.Is(err, nutrition.ErrRateLimited):
		return apperr.Wrap(apperr.CodeRateLimited, "USDA lookup limit reached. Try again shortly.", err)
	case errors.Is(err, nutrition.ErrBadKey):
		return apperr.Wrap(apperr.CodeAIUnavailable, "Nutrition lookup is not available right now.", err)
	default:
		return apperr.Wrap(apperr.CodeAIUnavailable, "Nutrition lookup is not available right now.", err)
	}
}

// GET /nutrition/search?q=boiled%20egg&prep=cooked
func (s *Server) nutritionSearch(w http.ResponseWriter, r *http.Request) {
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	if q == "" || len(q) > 120 {
		s.writeError(w, r, apperr.New(apperr.CodeValidation, "Enter a food name to search.").With("field", "q"))
		return
	}
	prep := strings.ToLower(r.URL.Query().Get("prep"))
	if prep != "raw" && prep != "cooked" {
		prep = ""
	}
	out, err := s.nutrition.Search(r.Context(), q, prep, 15)
	source := "USDA FoodData Central"
	if len(out) > 0 && out[0].SavedAt != "" {
		source = "USDA FoodData Central (saved copy, USDA unavailable)"
	}
	s.reply(w, r, http.StatusOK, map[string]any{"query": q, "prep": prep, "candidates": out, "source": source}, nutritionErr(err))
}

// GET /nutrition/food/{fdcId}
func (s *Server) nutritionFood(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("fdcId"), 10, 64)
	if err != nil || id <= 0 {
		s.writeError(w, r, apperr.New(apperr.CodeValidation, "Invalid FDC ID.").With("field", "fdcId"))
		return
	}
	f, err := s.nutrition.Food(r.Context(), id)
	s.reply(w, r, http.StatusOK, f, nutritionErr(err))
}

type calcRequest struct {
	Servings float64 `json:"servings"`
	Lines    []struct {
		Name  string  `json:"name"`
		Grams float64 `json:"grams"`
		FDCID int64   `json:"fdc_id"`
	} `json:"lines"`
}

// POST /nutrition/calculate — máy chủ tự đọc số liệu FDC theo fdc_id, không nhận số liệu từ client,
// để kết quả luôn truy được về USDA.
func (s *Server) nutritionCalculate(w http.ResponseWriter, r *http.Request) {
	var req calcRequest
	if err := decodeJSON(w, r, &req, 64<<10); err != nil {
		s.writeError(w, r, err)
		return
	}
	if len(req.Lines) == 0 || len(req.Lines) > maxCalcLines {
		s.writeError(w, r, apperr.New(apperr.CodeValidation, "Add between 1 and 30 ingredients.").With("field", "lines"))
		return
	}
	for i, l := range req.Lines {
		if l.Grams < 0 || l.Grams > 5000 {
			s.writeError(w, r, apperr.New(apperr.CodeValidation, "Grams must be between 0 and 5000.").With("line", i))
			return
		}
	}
	// Đọc số liệu USDA cho các dòng song song. Một dòng lỗi thì dòng đó "chưa tính" (giao diện hiện
	// "not counted"), không làm hỏng cả phép tính; chỉ báo lỗi khi không đọc được dòng nào.
	foods := make([]*nutrition.Food, len(req.Lines))
	errs := make([]error, len(req.Lines))
	var wg sync.WaitGroup
	for i, l := range req.Lines {
		if l.FDCID <= 0 {
			continue
		}
		wg.Add(1)
		go func(i int, id int64) {
			defer wg.Done()
			f, err := s.nutrition.Food(r.Context(), id)
			if err != nil {
				errs[i] = err
				return
			}
			foods[i] = &f
		}(i, l.FDCID)
	}
	wg.Wait()
	asked, failed := 0, 0
	var firstErr error
	lines := make([]nutrition.Line, 0, len(req.Lines))
	for i, l := range req.Lines {
		line := nutrition.Line{Name: l.Name, Grams: l.Grams}
		if l.FDCID > 0 {
			asked++
			if errs[i] != nil {
				failed++
				if firstErr == nil {
					firstErr = errs[i]
				}
			} else if f := foods[i]; f != nil {
				line.FDCID, line.Per100g = f.FDCID, f.Per100g
			}
		}
		lines = append(lines, line)
	}
	if asked > 0 && failed == asked {
		s.writeError(w, r, nutritionErr(firstErr))
		return
	}
	res := nutrition.Calculate(lines, req.Servings)
	type src struct {
		FDCID       int64  `json:"fdc_id"`
		Description string `json:"description"`
		DataType    string `json:"data_type"`
		RetrievedAt string `json:"retrieved_at"`
		Saved       bool   `json:"saved,omitempty"`
	}
	sources := []src{}
	source := "USDA FoodData Central"
	for _, f := range foods {
		if f != nil {
			sources = append(sources, src{f.FDCID, f.Description, f.DataType, f.RetrievedAt.Format("2006-01-02T15:04:05Z"), f.Saved})
			if f.Saved {
				source = "USDA FoodData Central (saved copy, USDA unavailable)"
			}
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"result": res, "sources": sources, "source": source})
}
