package fsstore

import (
	"context"
	"fmt"
	"time"

	"cloud.google.com/go/firestore"

	"github.com/smartlife-lab/mimi/backend/internal/c3names"
)

// Danh mục tên sản phẩm chuẩn hóa từ Channel3 (14/11): catalog_names/{product_key}, tiến độ
// job ở job_state/c3-names. Chỉ job ghi; app chưa đọc (bước sau dùng để chuẩn hóa tên).
func (s *Store) catalogNames() *firestore.CollectionRef { return s.c.Collection("catalog_names") }
func (s *Store) namesState() *firestore.DocumentRef {
	return s.c.Collection("job_state").Doc("c3-names")
}

func (s *Store) NamesProgress(ctx context.Context) (c3names.Progress, error) {
	var p c3names.Progress
	snap, err := s.namesState().Get(ctx)
	if isNotFound(err) {
		return p, nil
	}
	if err != nil {
		return p, fmt.Errorf("c3-names progress: %w", err)
	}
	if err := snap.DataTo(&p); err != nil {
		return p, fmt.Errorf("c3-names progress: %w", err)
	}
	return p, nil
}

func (s *Store) SaveNamesProgress(ctx context.Context, p c3names.Progress) error {
	if _, err := s.namesState().Set(ctx, p); err != nil {
		return fmt.Errorf("c3-names progress: %w", err)
	}
	return nil
}

// PutCatalogNames ghi đè theo khóa sản phẩm: tra lại cùng sản phẩm thì không sinh bản trùng.
func (s *Store) PutCatalogNames(ctx context.Context, names []c3names.Name) error {
	bw := s.c.BulkWriter(ctx)
	jobs := make([]*firestore.BulkWriterJob, 0, len(names))
	for _, n := range names {
		j, err := bw.Set(s.catalogNames().Doc(n.Key), n)
		if err != nil {
			bw.End()
			return fmt.Errorf("catalog names: %w", err)
		}
		jobs = append(jobs, j)
	}
	bw.End()
	for _, j := range jobs {
		if _, err := j.Results(); err != nil {
			return fmt.Errorf("catalog names: %w", err)
		}
	}
	return nil
}

// Channel3Budget đếm lượt search Channel3 mỗi ngày (giờ UTC) ở quota/channel3-YYYYMMDD, dùng
// chung cho mọi instance và job. Đủ Limit lượt thì trả false; hôm sau đếm lại.
type Channel3Budget struct {
	s     *Store
	limit int
	now   func() time.Time
}

// NewChannel3Budget trả nil khi limit <= 0 (không giới hạn).
func NewChannel3Budget(s *Store, limit int) *Channel3Budget {
	if limit <= 0 {
		return nil
	}
	return &Channel3Budget{s: s, limit: limit, now: time.Now}
}

func (b *Channel3Budget) Take(ctx context.Context) (bool, error) {
	day := b.now().UTC()
	ref := b.s.c.Collection("quota").Doc("channel3-" + day.Format("20060102"))
	ok := false
	err := b.s.c.RunTransaction(ctx, func(ctx context.Context, tx *firestore.Transaction) error {
		ok = false
		var count int64
		snap, err := tx.Get(ref)
		switch {
		case err == nil:
			count, _ = snap.Data()["count"].(int64)
		case !isNotFound(err):
			return err
		}
		if count >= int64(b.limit) {
			return nil
		}
		ok = true
		return tx.Set(ref, map[string]any{"count": count + 1, "limit": b.limit, "expire_at": day.Add(7 * 24 * time.Hour)})
	})
	if err != nil {
		return false, fmt.Errorf("channel3 budget: %w", err)
	}
	return ok, nil
}
