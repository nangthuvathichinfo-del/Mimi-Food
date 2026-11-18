package fsstore

import (
	"context"
	"fmt"
	"time"

	"cloud.google.com/go/firestore"

	"github.com/smartlife-lab/mimi/backend/internal/domain"
)

// ---------- Bước dữ liệu 2: trả tên tiếng Anh về như in trên bill (chốt 14/11) ----------
//
// Trước patch 0015, bill tiếng Anh quét khi app để tiếng Việt bị dịch tên sang tiếng Việt:
// name là tên dịch, original_name là tên theo bill, source_language = "en". App giờ chỉ chạy
// English nên đưa tên theo bill lên làm name (và bỏ original_name) ở ba chỗ: dòng trong
// receipts/{id}.lines, purchases/{id}, và tên món items/{group} khi món còn mang tên dịch đó
// (món người dùng tự đổi tên thì để nguyên). Chạy lại nhiều lần không đổi gì thêm.

// restoreEnglishName sửa một dòng tại chỗ; trả tên dịch cũ khi có sửa.
func restoreEnglishName(m map[string]any) (translated string, changed bool) {
	lang, _ := m["source_language"].(string)
	orig, _ := m["original_name"].(string)
	if lang != "en" || orig == "" {
		return "", false
	}
	translated, _ = m["name"].(string)
	m["name"], m["name_norm"], m["original_name"] = orig, domain.NormalizeVi(orig), ""
	return translated, true
}

func migrateEnglishNames(ctx context.Context, s *Store, uid string) error {
	u := s.user(uid)
	// group_key → (tên dịch → tên theo bill), để đổi tên món còn mang tên dịch.
	renamed := map[string]map[string]string{}
	note := func(m map[string]any, translated string) {
		g, _ := m["group_key"].(string)
		if g == "" || translated == "" {
			return
		}
		if renamed[g] == nil {
			renamed[g] = map[string]string{}
		}
		renamed[g][translated] = m["name"].(string)
	}
	bw := s.c.BulkWriter(ctx)
	var jobs []*firestore.BulkWriterJob
	fail := func(err error) error {
		bw.End()
		return fmt.Errorf("english names: %w", err)
	}
	recs, err := u.Collection("receipts").Documents(ctx).GetAll()
	if err != nil {
		return fail(err)
	}
	for _, d := range recs {
		ls, ok := d.Data()["lines"].([]any)
		if !ok {
			continue
		}
		changed := false
		for _, x := range ls {
			if lm, ok := x.(map[string]any); ok {
				if tr, ok := restoreEnglishName(lm); ok {
					changed = true
					note(lm, tr)
				}
			}
		}
		if changed {
			j, err := bw.Update(d.Ref, []firestore.Update{{Path: "lines", Value: ls}})
			if err != nil {
				return fail(err)
			}
			jobs = append(jobs, j)
		}
	}
	purchases, err := u.Collection("purchases").Where("source_language", "==", "en").Documents(ctx).GetAll()
	if err != nil {
		return fail(err)
	}
	for _, d := range purchases {
		m := d.Data()
		tr, ok := restoreEnglishName(m)
		if !ok {
			continue
		}
		note(m, tr)
		j, err := bw.Update(d.Ref, []firestore.Update{
			{Path: "name", Value: m["name"]}, {Path: "name_norm", Value: m["name_norm"]}, {Path: "original_name", Value: ""},
		})
		if err != nil {
			return fail(err)
		}
		jobs = append(jobs, j)
	}
	for g, names := range renamed {
		snap, err := u.Collection("items").Doc(g).Get(ctx)
		if isNotFound(err) {
			continue
		}
		if err != nil {
			return fail(err)
		}
		m := snap.Data()
		if byUser, _ := m["name_by_user"].(bool); byUser {
			continue
		}
		cur, _ := m["name"].(string)
		orig, ok := names[cur]
		if !ok {
			continue
		}
		j, err := bw.Update(snap.Ref, []firestore.Update{
			{Path: "name", Value: orig}, {Path: "name_norm", Value: domain.NormalizeVi(orig)}, {Path: "updated_at", Value: time.Now()},
		})
		if err != nil {
			return fail(err)
		}
		jobs = append(jobs, j)
	}
	bw.End()
	for _, j := range jobs {
		if _, err := j.Results(); err != nil {
			return fmt.Errorf("english names: %w", err)
		}
	}
	return nil
}
