package fsstore

import (
	"context"
	"fmt"
	"time"

	"cloud.google.com/go/firestore"
	"google.golang.org/api/iterator"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"

	"github.com/smartlife-lab/mimi/backend/internal/taxonomy"
)

// Nhóm sản phẩm Mimi tự thêm theo quy tắc chuẩn hóa (patch 0027): taxonomy_groups/{group_key},
// dùng chung cho mọi người dùng. Danh mục 863 nhóm trong groups.json chỉ là bản tham khảo.
func (s *Store) groups() *firestore.CollectionRef { return s.c.Collection("taxonomy_groups") }

type groupDoc struct {
	Group   taxonomy.Group `firestore:"group"`
	Created time.Time      `firestore:"created"`
}

// PutGroup ghi nhóm mới nếu khóa chưa có; hai máy chủ cùng tạo một khóa thì nhóm ghi trước
// thắng và cả hai trả về nhóm đó.
func (s *Store) PutGroup(ctx context.Context, g taxonomy.Group) (taxonomy.Group, error) {
	ref := s.groups().Doc(g.Key)
	_, err := ref.Create(ctx, groupDoc{Group: g, Created: time.Now().UTC()})
	if err == nil {
		return g, nil
	}
	if status.Code(err) != codes.AlreadyExists {
		return g, fmt.Errorf("taxonomy group put: %w", err)
	}
	got, ok, err := s.GetGroup(ctx, g.Key)
	if err != nil || !ok {
		return g, fmt.Errorf("taxonomy group put: %w", err)
	}
	return got, nil
}

func (s *Store) GetGroup(ctx context.Context, key string) (taxonomy.Group, bool, error) {
	snap, err := s.groups().Doc(key).Get(ctx)
	if isNotFound(err) {
		return taxonomy.Group{}, false, nil
	}
	if err != nil {
		return taxonomy.Group{}, false, fmt.Errorf("taxonomy group get: %w", err)
	}
	var d groupDoc
	if err := snap.DataTo(&d); err != nil {
		return taxonomy.Group{}, false, fmt.Errorf("taxonomy group get: %w", err)
	}
	return d.Group, true, nil
}

// ListGroups trả mọi nhóm tự thêm, cũ trước mới sau (nạp lúc khởi động, xuất để xem lại).
func (s *Store) ListGroups(ctx context.Context) ([]taxonomy.Group, error) {
	it := s.groups().OrderBy("created", firestore.Asc).Documents(ctx)
	defer it.Stop()
	var out []taxonomy.Group
	for {
		snap, err := it.Next()
		if err == iterator.Done {
			return out, nil
		}
		if err != nil {
			return out, fmt.Errorf("taxonomy groups list: %w", err)
		}
		var d groupDoc
		if err := snap.DataTo(&d); err == nil {
			out = append(out, d.Group)
		}
	}
}
