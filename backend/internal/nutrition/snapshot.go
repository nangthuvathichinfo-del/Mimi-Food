package nutrition

import (
	"context"
	"crypto/sha1"
	"encoding/hex"
	"errors"
	"strings"
	"time"
)

// Snapshot stores copies of USDA results already fetched (Firestore in the cloud). When USDA fails temporarily
// (no connection, quota used up, key rejected), that copy is returned with its fetch date, instead of leaving S05 empty.
// The numbers in the copy are still USDA's, never generated. NotFound never uses the copy.
type Snapshot interface {
	GetSearch(ctx context.Context, key string) (cands []Candidate, savedAt time.Time, ok bool, err error)
	PutSearch(ctx context.Context, key string, cands []Candidate, savedAt time.Time) error
	GetFood(ctx context.Context, id int64) (f Food, ok bool, err error)
	PutFood(ctx context.Context, f Food) error
}

// WithSnapshot enables the fallback copy.
func (c *Client) WithSnapshot(s Snapshot) *Client {
	c.snap = s
	return c
}

// SearchKey: a stable key for one search (lower case, collapsed spaces, plus raw/cooked).
func SearchKey(query, prep string) string {
	q := strings.Join(strings.Fields(strings.ToLower(query)), " ")
	h := sha1.Sum([]byte(q + "|" + prep))
	return hex.EncodeToString(h[:])
}

// fallbackable: a temporary USDA error where the copy may be used.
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
