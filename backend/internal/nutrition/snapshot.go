package nutrition

import (
	"context"
	"crypto/sha1"
	"encoding/hex"
	"errors"
	"strings"
	"time"
)

// Snapshot lưu bản sao kết quả USDA đã lấy được (Firestore trên cloud). Khi USDA lỗi tạm thời
// (mất kết nối, hết lượt, khóa bị từ chối) thì trả bản sao đó, ghi rõ ngày lấy, thay vì để S05 trống.
// Số liệu trong bản sao vẫn là số của USDA, không tự sinh. NotFound thì không dùng bản sao.
type Snapshot interface {
	GetSearch(ctx context.Context, key string) (cands []Candidate, savedAt time.Time, ok bool, err error)
	PutSearch(ctx context.Context, key string, cands []Candidate, savedAt time.Time) error
	GetFood(ctx context.Context, id int64) (f Food, ok bool, err error)
	PutFood(ctx context.Context, f Food) error
}

// WithSnapshot bật bản sao dự phòng.
func (c *Client) WithSnapshot(s Snapshot) *Client {
	c.snap = s
	return c
}

// SearchKey: khóa ổn định cho một lần tìm (chữ thường, gộp khoảng trắng, kèm raw/cooked).
func SearchKey(query, prep string) string {
	q := strings.Join(strings.Fields(strings.ToLower(query)), " ")
	h := sha1.Sum([]byte(q + "|" + prep))
	return hex.EncodeToString(h[:])
}

// fallbackable: lỗi tạm thời của USDA, có thể dùng bản sao.
func fallbackable(err error) bool {
	return err != nil && !errors.Is(err, ErrNotFound) && (errors.Is(err, ErrUpstream) || errors.Is(err, ErrRateLimited) || errors.Is(err, ErrBadKey))
}

func (c *Client) searchFromSnapshot(ctx context.Context, query, prep string, cause error) ([]Candidate, error) {
	if c.snap == nil || !fallbackable(cause) {
		return nil, cause
	}
	cands, at, ok, err := c.snap.GetSearch(ctx, SearchKey(query, prep))
	if err != nil || !ok || len(cands) == 0 {
		return nil, cause
	}
	saved := at.UTC().Format(time.RFC3339)
	out := make([]Candidate, len(cands))
	for i, cd := range cands {
		cd.SavedAt = saved
		out[i] = cd
	}
	return out, nil
}

func (c *Client) foodFromSnapshot(ctx context.Context, id int64, cause error) (Food, error) {
	if c.snap == nil || !fallbackable(cause) {
		return Food{}, cause
	}
	f, ok, err := c.snap.GetFood(ctx, id)
	if err != nil || !ok {
		return Food{}, cause
	}
	f.Saved = true
	return f, nil
}
