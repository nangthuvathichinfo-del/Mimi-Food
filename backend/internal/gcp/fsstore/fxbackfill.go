package fsstore

import (
	"context"
	"fmt"

	"cloud.google.com/go/firestore"

	"github.com/smartlife-lab/mimi/backend/internal/domain"
	"github.com/smartlife-lab/mimi/backend/internal/receipt"
)

// ---------- Bước dữ liệu 3: hóa đơn ngoại tệ thiếu tỷ giá (lỗi 14/11) ----------
//
// Bill mua trước ngày job fx-sync chạy lần đầu không tìm được tỷ giá: mọi dòng lưu không có
// giá VND và hóa đơn hiện tổng $0.00. Rate giờ lấy tỷ giá gần nhất sau ngày mua; bước này
// quy đổi lại các hóa đơn đã lưu: dòng trong receipts, purchases, và cộng vào tổng tháng.
// Chỉ sửa hóa đơn còn fx = null, trong transaction, nên chạy lại không cộng hai lần.
// Hóa đơn mua hộ (có món của người khác) để nguyên vì tiền chia cho nhiều người.

func migrateFXBackfill(ctx context.Context, s *Store, uid string) error {
	u := s.user(uid)
	recs, err := u.Collection("receipts").Where("fx", "==", nil).Documents(ctx).GetAll()
	if err != nil {
		return fmt.Errorf("fx backfill: %w", err)
	}
	for _, d := range recs {
		cur, _ := d.Data()["currency"].(string)
		if cur == "" || cur == "VND" {
			continue
		}
		on, err := domain.ParseDate(fmt.Sprint(d.Data()["purchased_on"]))
		if err != nil {
			continue
		}
		rate, ok, err := s.Rate(ctx, cur, on)
		if err != nil {
			return fmt.Errorf("fx backfill: %w", err)
		}
		if !ok {
			continue // chưa có tỷ giá nào: để lần sau
		}
		if err := s.backfillReceipt(ctx, u, d.Ref, cur, rate); err != nil {
			return err
		}
	}
	return nil
}

func (s *Store) backfillReceipt(ctx context.Context, u, ref *firestore.DocumentRef, cur string, rate receipt.FX) error {
	return s.c.RunTransaction(ctx, func(ctx context.Context, tx *firestore.Transaction) error {
		snap, err := tx.Get(ref)
		if err != nil {
			return err
		}
		m := snap.Data()
		if m["fx"] != nil {
			return nil // đã sửa
		}
		if a, _ := m["assignment_id"].(string); a != "" {
			return nil
		}
		ls, _ := m["lines"].([]any)
		for _, x := range ls {
			if l, ok := x.(map[string]any); ok {
				if o, _ := l["inventory_owner"].(string); o != "" && o != u.ID {
					return nil
				}
			}
		}
		var total, disc int64
		byCat := map[string]int64{}
		type upd struct {
			id  string
			vnd int64
		}
		var ups []upd
		for _, x := range ls {
			l, ok := x.(map[string]any)
			if !ok || l["line_total_vnd"] != nil {
				continue
			}
			orig, _ := l["orig"].(string)
			v, neg, ok := receipt.ToVND(orig, cur, &rate)
			if !ok {
				continue
			}
			if neg { // dòng giảm giá in số âm: trừ vào tổng
				disc += int64(v)
				continue
			}
			l["line_total_vnd"], l["price_source"] = int64(v), receipt.PriceReceipt
			total += int64(v)
			c, _ := l["category_key"].(string)
			byCat[catOrOther(c)] += int64(v)
			id, _ := l["line_id"].(string)
			ups = append(ups, upd{id, int64(v)})
		}
		if total == 0 {
			return nil
		}
		total -= min(disc, total)
		pon, _ := m["purchased_on"].(string)
		pd, err := domain.ParseDate(pon)
		if err != nil {
			return nil
		}
		// Ghi sau khi đọc xong (quy tắc transaction Firestore).
		if err := tx.Update(ref, []firestore.Update{
			{Path: "lines", Value: ls}, {Path: "fx", Value: fxDoc(&rate)},
			{Path: "total_vnd", Value: total}, {Path: "discount_vnd", Value: disc},
		}); err != nil {
			return err
		}
		for _, p := range ups {
			if err := tx.Set(u.Collection("purchases").Doc(ref.ID+"_"+p.id), map[string]any{
				"line_total_vnd": p.vnd, "price_source": receipt.PriceReceipt,
			}, firestore.MergeAll); err != nil {
				return err
			}
		}
		cat := map[string]any{}
		for c, v := range byCat {
			cat[c] = firestore.Increment(v)
		}
		return tx.Set(u.Collection("months").Doc(pd.Month()), map[string]any{
			"spent_vnd": firestore.Increment(total), "discount_vnd": firestore.Increment(disc), "by_category": cat,
		}, firestore.MergeAll)
	})
}
