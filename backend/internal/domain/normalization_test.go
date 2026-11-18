package domain_test

import (
	"strings"
	"testing"

	"github.com/smartlife-lab/mimi/backend/internal/domain"
	"github.com/smartlife-lab/mimi/backend/internal/taxonomy"
)

// Nhóm trong bảng 0.1 mục 19 không trùng tên với nhãn 0.2: map tay sang nhóm gần nhất,
// "" nghĩa là taxonomy chưa có nhóm này và dòng thành món tự đặt tên (custom).
var groupAliases = map[string]string{
	"Nước uống":   "nuoc-khoang",
	"Phở ăn liền": "mi-an-lien",
	"Pin AA":      "",
}

// Bộ 100 ca 0.1 mục 19 đầu-cuối: tên nhóm của ca phải là một nhóm active trong taxonomy 0.2,
// và đơn vị canonical đọc từ tên phải khớp đơn vị mặc định của nhóm (trừ nhóm "source").
func TestSamplesMatchTaxonomy(t *testing.T) {
	byLabel := map[string]taxonomy.Group{}
	for _, g := range taxonomy.All().Groups {
		byLabel[strings.ToLower(g.Labels.VI)] = g
	}
	for _, c := range domain.Samples() {
		g, ok := byLabel[strings.ToLower(c.GroupName)]
		if key, alias := groupAliases[c.GroupName]; alias {
			if key == "" {
				continue
			}
			g, ok = taxonomy.Lookup(key)
		}
		if !ok {
			t.Errorf("#%d %q: group %q is not in taxonomy 0.2", c.N, c.Input, c.GroupName)
			continue
		}
		if !taxonomy.Has(g.Key) {
			t.Errorf("#%d: group %s is inactive", c.N, g.Key)
		}
		if g.Unit != "source" && g.Unit != string(c.Unit) {
			t.Errorf("#%d %q: canonical %s but group %s uses %s", c.N, c.Input, c.Unit, g.Key, g.Unit)
		}
		if got := domain.ParsePackaging(c.Input); got.Unit != c.Unit {
			t.Errorf("#%d: parsed unit %s, want %s", c.N, got.Unit, c.Unit)
		}
	}
}

// 14/11: tên sản phẩm Mỹ (Channel3, bill tiếng Anh) bỏ oz, lb, fl oz, count, pack of.
func TestStripQuantityUS(t *testing.T) {
	for in, want := range map[string]string{
		"Jif Creamy Peanut Butter, 16 oz Jar":  "Jif Creamy Peanut Butter Jar",
		"Jif Creamy Peanut Butter 16oz":        "Jif Creamy Peanut Butter",
		"Dawn Ultra Dish Soap 19.4 fl oz":      "Dawn Ultra Dish Soap",
		"Dawn Ultra Dish Soap, 28 fl. oz.":     "Dawn Ultra Dish Soap",
		"Bounty Paper Towels, 12 Count":        "Bounty Paper Towels",
		"LaCroix Sparkling Water (Pack of 12)": "LaCroix Sparkling Water",
		"Coca-Cola 12-Pack Cans":               "Coca-Cola Cans",
		"Purina Cat Chow 15-lb bag":            "Purina Cat Chow bag",
		"Great Value Whole Milk, 1 gal":        "Great Value Whole Milk",
		"Sure diacerna 900g":                   "Sure diacerna",
	} {
		if got := domain.StripQuantity(in); got != want {
			t.Errorf("domain.StripQuantity(%q) = %q, want %q", in, got, want)
		}
	}
	if q, u := domain.ToBase(16, "oz"); u != domain.UnitGram || q < 453 || q > 454 {
		t.Errorf("16 oz = %v %v", q, u)
	}
}

// File danh mục 2.000 sản phẩm (14/11): bỏ quy cách, giữ variant, không để dấu ngăn cách trơ.
func TestNormalizeCatalogNames(t *testing.T) {
	for in, want := range map[string]string{
		"Tide Liquid laundry detergent – Original – 46 fl oz":                    "Tide Liquid laundry detergent – original",
		"Pampers Size 4 diapers – Sensitive – Size 4 / 60 ct":                    "Pampers Size 4 diapers – sensitive – size 4",
		"Nature's Bounty Vitamin C supplement – Vitamin C 1000 mg – 250 tablets": "Nature's Bounty Vitamin C supplement – vitamin C",
	} {
		brand := strings.Fields(in)[0]
		if strings.HasPrefix(in, "Nature's") {
			brand = "Nature's Bounty"
		}
		if got := domain.NormalizeProductName(in, brand, in, taxonomy.Brand).DetailName; got != want {
			t.Errorf("%q → %q, want %q", in, got, want)
		}
	}
}
