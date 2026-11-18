package taxonomy

import (
	"errors"
	"sort"
	"strings"
	"unicode"

	"github.com/smartlife-lab/mimi/backend/internal/domain"
)

// ---------- Nhóm mới theo quy tắc chuẩn hóa (patch 0027, chốt 14/11) ----------
//
// Danh mục là danh sách tham khảo. Gặp sản phẩm không hợp nhóm nào, Mimi tạo nhóm theo đúng
// quy ước của danh mục và thêm vào danh sách chung:
//   - tên nhóm tiếng Anh là loại hàng chung, chữ đầu viết hoa ("Scent booster"): không hãng,
//     không cỡ / số lượng, không mùi vị hay biến thể;
//   - khóa nhóm sinh từ tên tiếng Anh: chữ thường, gạch nối ("scent-booster");
//   - thuộc một nhóm cha có sẵn; đơn vị gốc g, ml hoặc đếm (count_unit);
//   - kiểu mua mặc định replenishment; quyền mua theo nhóm cha (thuốc, đồ y tế, thực phẩm bổ sung
//     hỏi lại; bia rượu chỉ theo dõi);
//   - trùng tên hoặc tên gọi khác của nhóm có sẵn (kể cả số ít / số nhiều) thì dùng nhóm có sẵn.

// Proposal là nhóm AI đề xuất cho một món không hợp nhóm nào.
type Proposal struct {
	LabelEN     string `json:"label_en"`
	LabelVI     string `json:"label_vi"`
	Parent      string `json:"parent"`
	Measurement string `json:"measurement"` // mass | volume | count
	CountUnit   string `json:"count_unit"`  // piece, roll, sheet... khi count
}

// ErrBadProposal: đề xuất không theo quy tắc (tên có số, có hãng, nhóm cha lạ...). Món vẫn lưu,
// chỉ chưa có nhóm.
var ErrBadProposal = errors.New("taxonomy: proposal breaks the naming rules")

var countUnits = map[string]bool{
	"piece": true, "roll": true, "sheet": true, "bag": true, "pack": true, "pair": true, "egg": true,
	"tablet": true, "pod": true, "sachet": true, "tube": true,
}

// CountUnits trả các đơn vị đếm được phép, theo thứ tự chữ cái (làm enum cho Gemini).
func CountUnits() []string {
	out := make([]string, 0, len(countUnits))
	for u := range countUnits {
		out = append(out, u)
	}
	sort.Strings(out)
	return out
}

var permissionByParent = map[string]string{
	"beer-wine-spirits": PermAgeRestricted, "medicine-first-aid": PermOTCReview,
	"vitamins-supplements": PermWellnessReview, "medical-supplies": PermHealthReview,
}

// Resolve áp quy tắc lên một đề xuất: trả nhóm có sẵn (existing=true) khi trùng, hoặc nhóm mới
// chuẩn hóa (chưa thêm; gọi Add sau khi lưu được).
func Resolve(p Proposal) (g Group, existing bool, err error) {
	label := cleanLabel(p.LabelEN)
	if label == "" {
		return Group{}, false, ErrBadProposal
	}
	if old, ok := matchLabel(label); ok {
		return old, true, nil
	}
	key := slug(label)
	if old, ok := Lookup(key); ok {
		return old, true, nil
	}
	if !hasParent(p.Parent) {
		return Group{}, false, ErrBadProposal
	}
	g = Group{Key: key, Parent: p.Parent, Labels: Labels{EN: label, VI: cleanVI(p.LabelVI, label)}, Active: true, Auto: true,
		Behavior: "replenishment", Permission: PermStandard}
	if perm, ok := permissionByParent[p.Parent]; ok {
		g.Permission = perm
	}
	switch p.Measurement {
	case "mass":
		g.Measurement, g.Unit = MeasureMass, "g"
	case "volume":
		g.Measurement, g.Unit = MeasureVolume, "ml"
	case "count":
		cu := strings.ToLower(strings.TrimSpace(p.CountUnit))
		if !countUnits[cu] {
			cu = "piece"
		}
		g.Measurement, g.Unit, g.CountUnit = MeasureCount, "item", cu
	default:
		return Group{}, false, ErrBadProposal
	}
	return g, false, nil
}

// cleanLabel: tên loại hàng tiếng Anh 3–40 ký tự, chỉ chữ, khoảng trắng, gạch nối, &, dấu nháy;
// không số (cỡ, số lượng), không mở đầu bằng tên hãng. Viết hoa chữ đầu, còn lại giữ chữ thường.
func cleanLabel(s string) string {
	s = strings.Join(strings.Fields(s), " ")
	if n := len([]rune(s)); n < 3 || n > 40 {
		return ""
	}
	for _, r := range s {
		if !(unicode.IsLetter(r) && r < unicode.MaxASCII+1 || r == ' ' || r == '-' || r == '&' || r == '\'') {
			return ""
		}
	}
	words := strings.Fields(s)
	for n := min(3, len(words)); n >= 1; n-- {
		if _, ok := Brand(strings.Join(words[:n], " ")); ok {
			return ""
		}
	}
	s = strings.ToLower(s)
	return strings.ToUpper(s[:1]) + s[1:]
}

func cleanVI(vi, en string) string {
	vi = strings.Join(strings.Fields(vi), " ")
	if vi == "" || len([]rune(vi)) > 40 || strings.ContainsAny(vi, "0123456789") {
		return en
	}
	r := []rune(vi)
	return string(unicode.ToUpper(r[0])) + string(r[1:])
}

func slug(s string) string {
	var b strings.Builder
	dash := false
	for _, r := range strings.ToLower(s) {
		if r >= 'a' && r <= 'z' {
			b.WriteRune(r)
			dash = false
		} else if !dash && b.Len() > 0 {
			b.WriteByte('-')
			dash = true
		}
	}
	return strings.Trim(b.String(), "-")
}

func hasParent(key string) bool {
	mu.RLock()
	defer mu.RUnlock()
	for _, p := range data.Parents {
		if p.Key == key {
			return true
		}
	}
	return false
}

// matchLabel tìm nhóm có tên tiếng Anh hoặc tên gọi khác trùng (bỏ số nhiều, không phân biệt hoa thường).
func matchLabel(label string) (Group, bool) {
	want := stemPhrase(label)
	mu.RLock()
	defer mu.RUnlock()
	for _, g := range data.Groups {
		if !g.Active {
			continue
		}
		if stemPhrase(g.Labels.EN) == want {
			return g, true
		}
		for _, a := range g.Aliases {
			if stemPhrase(a) == want {
				return g, true
			}
		}
	}
	return Group{}, false
}

func stemPhrase(s string) string {
	ws := strings.Fields(strings.ToLower(domain.NormalizeVi(s)))
	for i, w := range ws {
		ws[i] = stemWord(w)
	}
	return strings.Join(ws, " ")
}

func stemWord(w string) string {
	switch {
	case len(w) > 4 && strings.HasSuffix(w, "ies"):
		return w[:len(w)-3] + "y"
	case len(w) > 4 && (strings.HasSuffix(w, "ches") || strings.HasSuffix(w, "shes") || strings.HasSuffix(w, "xes") || strings.HasSuffix(w, "sses")):
		return w[:len(w)-2]
	case len(w) > 3 && strings.HasSuffix(w, "s") && !strings.HasSuffix(w, "ss"):
		return w[:len(w)-1]
	}
	return w
}
