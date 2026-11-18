package order

import (
	"fmt"

	"github.com/smartlife-lab/mimi/backend/internal/domain"
	"github.com/smartlife-lab/mimi/backend/internal/taxonomy"
)

// Mandate là Household Mandate (Mimi 2.0 mục 13): phạm vi Mimi được tự mua online.
// Chỉ áp dụng cho Mimi Online Shopping, không áp dụng cho người mua offline.
type Mandate struct {
	Enabled           bool     `json:"enabled"`             // false: mọi đơn đều cần người dùng duyệt (ASK)
	Categories        []string `json:"categories"`          // danh mục được phép: grocery, household
	PriceTolerancePct int      `json:"price_tolerance_pct"` // 0..50: giá được cao hơn snapshot tốt nhất bao nhiêu %
	MaxOrderVND       int64    `json:"max_order_vnd"`       // trần mỗi đơn; 0: không đặt trần
}

// DefaultMandate: bật sẵn (người dùng chốt 04/11: mua online là mặc định, không phải vào
// Cài đặt), chỉ cho grocery và household, dung sai giá 10%, tối đa 1 triệu/đơn.
func DefaultMandate() Mandate {
	return Mandate{Enabled: true, Categories: []string{CategoryGrocery, CategoryHousehold}, PriceTolerancePct: 10, MaxOrderVND: 1_000_000}
}

func (m Mandate) Validate() error {
	if m.PriceTolerancePct < 0 || m.PriceTolerancePct > 50 {
		return fmt.Errorf("price_tolerance_pct must be 0..50")
	}
	if m.MaxOrderVND < 0 || m.MaxOrderVND > int64(domain.MaxLineVND) {
		return fmt.Errorf("budget out of range")
	}
	for _, c := range m.Categories {
		if c != CategoryGrocery && c != CategoryHousehold {
			return fmt.Errorf("unknown category %q", c)
		}
	}
	return nil
}

// Result của Household Mandate.
type Result string

const (
	Allow Result = "ALLOW"
	Ask   Result = "ASK"
	Block Result = "BLOCK"
)

// Reason giải thích một kết quả ASK/BLOCK, kèm khóa món nếu thuộc một dòng.
type Reason struct {
	Key    string `json:"key,omitempty"`
	Code   string `json:"code"` // not_in_plan | quantity_guard | category | price_guard | budget_order | delivery_guard | mandate_off | age_restricted | manual_review
	Result Result `json:"result"`
	Detail string `json:"detail"`
}

// Decision là kết quả đánh giá cả giỏ online.
type Decision struct {
	Result  Result   `json:"result"`
	Reasons []Reason `json:"reasons"`
}

// MaxAuthorizedPrice = Latest Best Price Snapshot × (1 + Price Tolerance), làm tròn xuống đồng.
func MaxAuthorizedPrice(snapshot int64, tolerancePct int) int64 {
	return snapshot * int64(100+tolerancePct) / 100
}

// Evaluate áp Household Mandate lên giỏ online:
//
//	Plan Item + Quantity + Price + Budget + Merchant + Need-by → ALLOW / ASK / BLOCK
//
// BLOCK: vi phạm rule cứng (món ngoài Kế hoạch, vượt số lượng, danh mục không được phép).
// ASK: ngoại lệ cần người dùng duyệt (giá vượt dung sai, vượt ngân sách, giao không kịp,
// mandate chưa bật, nhóm cần xem lại như thuốc, đồ y tế, thực phẩm bổ sung). Bia rượu (giới hạn
// tuổi) chỉ theo dõi, không mua hộ: BLOCK. Promotion không tạo nhu cầu: giỏ chỉ gồm món đã có trong Kế hoạch.
func Evaluate(m Mandate, b Basket) Decision {
	// Anh chốt 13/11: bỏ bật/tắt mua online và danh mục được phép. Người dùng lập kế hoạch, Mimi
	// khảo giá và đề xuất; bấm thanh toán là đồng ý, không cần bước duyệt riêng. Chỉ chặn món ngoài
	// kế hoạch hoặc vượt số lượng; giá cao hơn lần quét hoặc giao trễ thì hỏi lại (ASK).
	d := Decision{Result: Allow, Reasons: []Reason{}}
	add := func(r Reason) {
		d.Reasons = append(d.Reasons, r)
		if r.Result == Block || (r.Result == Ask && d.Result == Allow) {
			d.Result = r.Result
		}
	}
	for _, l := range b.Lines {
		if !l.InPlan {
			add(Reason{Key: l.Key, Code: "not_in_plan", Result: Block, Detail: "Món không có trong Kế hoạch"})
			continue
		}
		switch l.Permission {
		case taxonomy.PermAgeRestricted:
			add(Reason{Key: l.Key, Code: "age_restricted", Result: Block, Detail: "Hàng giới hạn tuổi: Mimi chỉ theo dõi, không mua hộ"})
		case taxonomy.PermHealthReview, taxonomy.PermOTCReview, taxonomy.PermWellnessReview:
			add(Reason{Key: l.Key, Code: "manual_review", Result: Ask, Detail: "Thuốc, đồ y tế hoặc thực phẩm bổ sung: cần bạn xem lại"})
		}
		if l.OverPlan {
			add(Reason{Key: l.Key, Code: "quantity_guard", Result: Block, Detail: "Vượt số lượng Kế hoạch cho phép"})
		}
		if maxP := MaxAuthorizedPrice(l.SnapshotPriceVND, m.PriceTolerancePct); l.UnitPriceVND > maxP {
			add(Reason{Key: l.Key, Code: "price_guard", Result: Ask,
				Detail: fmt.Sprintf("Giá %dđ cao hơn mức cho phép %dđ (snapshot %dđ + %d%%)", l.UnitPriceVND, maxP, l.SnapshotPriceVND, m.PriceTolerancePct)})
		}
		if l.NeedBy != "" && l.ETA != "" {
			need, err1 := domain.ParseDate(l.NeedBy)
			eta, err2 := domain.ParseDate(l.ETA)
			if err1 == nil && err2 == nil && eta.After(need) {
				add(Reason{Key: l.Key, Code: "delivery_guard", Result: Ask, Detail: "Giao dự kiến " + l.ETA + ", sau ngày cần " + l.NeedBy})
			}
		}
	}
	return d
}
