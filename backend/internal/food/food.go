// Package food: dữ liệu Mimi Food lưu trên máy chủ (#BuildHybridAI 2026, roadmap 22/11).
//
//   - Feedback (Stage 9): người dùng xác nhận hay sửa kết quả AI. Chỉ dùng để đánh giá và phân tích,
//     KHÔNG dùng để huấn luyện model.
//   - Profile (Stage 10): mục tiêu, sở thích, món cần tránh, làm ngữ cảnh nhẹ cho "What Should I Eat Today?".
package food

import (
	"strings"
	"time"
	"unicode/utf8"

	"github.com/smartlife-lab/mimi/backend/internal/apperr"
)

// Dish là một kết quả món ăn (của AI hoặc sau khi người dùng sửa).
type Dish struct {
	Name        string   `json:"name" firestore:"name"`
	Ingredients []string `json:"ingredients" firestore:"ingredients"`
}

// Feedback: một lần người dùng xác nhận hoặc sửa kết quả quét.
type Feedback struct {
	ScanID          string    `json:"scan_id" firestore:"scan_id"`
	Verdict         string    `json:"verdict" firestore:"verdict"` // correct | edited
	Prediction      Dish      `json:"prediction" firestore:"prediction"`
	Correction      Dish      `json:"correction" firestore:"correction"`
	Alternatives    []string  `json:"alternatives" firestore:"alternatives"`
	InferenceSource string    `json:"inference_source" firestore:"inference_source"` // local | cloud | unknown
	Model           string    `json:"model" firestore:"model"`
	PromptVersion   string    `json:"prompt_version" firestore:"prompt_version"`
	Platform        string    `json:"platform" firestore:"platform"` // web | android
	CreatedAt       time.Time `json:"created_at" firestore:"created_at"`
}

// Profile: ngữ cảnh nhẹ cho gợi ý bữa ăn.
type Profile struct {
	Goal        string    `json:"goal" firestore:"goal"`               // ví dụ: high protein
	Preferences []string  `json:"preferences" firestore:"preferences"` // ví dụ: Vietnamese food
	Avoid       []string  `json:"avoid" firestore:"avoid"`             // ví dụ: peanuts
	UpdatedAt   time.Time `json:"updated_at" firestore:"updated_at"`
}

func clean(s string, max int) string {
	s = strings.Join(strings.Fields(s), " ")
	for utf8.RuneCountInString(s) > max {
		r := []rune(s)
		s = string(r[:max])
	}
	return s
}

func cleanList(xs []string, n, max int) []string {
	out := []string{}
	seen := map[string]bool{}
	for _, x := range xs {
		x = clean(x, max)
		k := strings.ToLower(x)
		if x == "" || seen[k] {
			continue
		}
		seen[k] = true
		out = append(out, x)
		if len(out) == n {
			break
		}
	}
	return out
}

func oneOf(v string, ok ...string) string {
	for _, o := range ok {
		if v == o {
			return v
		}
	}
	return ok[len(ok)-1]
}

// Clean kiểm tra và chuẩn hóa feedback trước khi lưu.
func (f Feedback) Clean(now time.Time) (Feedback, error) {
	f.ScanID = clean(f.ScanID, 64)
	if f.ScanID == "" || strings.ContainsAny(f.ScanID, "/.") {
		return f, apperr.New(apperr.CodeValidation, "Invalid scan id.").With("field", "scan_id")
	}
	if f.Verdict != "correct" && f.Verdict != "edited" {
		return f, apperr.New(apperr.CodeValidation, "Verdict must be correct or edited.").With("field", "verdict")
	}
	f.Prediction = Dish{Name: clean(f.Prediction.Name, 120), Ingredients: cleanList(f.Prediction.Ingredients, 30, 80)}
	f.Correction = Dish{Name: clean(f.Correction.Name, 120), Ingredients: cleanList(f.Correction.Ingredients, 30, 80)}
	f.Alternatives = cleanList(f.Alternatives, 3, 120)
	f.InferenceSource = oneOf(f.InferenceSource, "local", "cloud", "unknown")
	f.Model = clean(f.Model, 120)
	f.PromptVersion = clean(f.PromptVersion, 40)
	f.Platform = oneOf(f.Platform, "android", "web")
	f.CreatedAt = now.UTC()
	return f, nil
}

// Clean chuẩn hóa profile.
func (p Profile) Clean(now time.Time) Profile {
	return Profile{Goal: clean(p.Goal, 80), Preferences: cleanList(p.Preferences, 10, 60), Avoid: cleanList(p.Avoid, 10, 60), UpdatedAt: now.UTC()}
}
