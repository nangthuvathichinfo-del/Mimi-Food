package taxonomy

import (
	"testing"

	"github.com/smartlife-lab/mimi/backend/internal/domain"
)

// QA checklist của 0.2 mục 12.
func TestTaxonomyData(t *testing.T) {
	d := All()
	base := d.Groups[:0:0]
	for _, g := range d.Groups {
		if !g.Auto { // nhóm tự thêm (test khác của gói) không nằm trong groups.json
			base = append(base, g)
		}
	}
	d.Groups = base
	if d.Version != "1.4" || len(d.Groups) != 863 || len(d.Parents) != 41 {
		t.Fatalf("version %s, %d groups, %d parents", d.Version, len(d.Groups), len(d.Parents))
	}
	parents := map[string]bool{}
	for _, p := range d.Parents {
		parents[p.Key] = true
	}
	seen := map[string]bool{}
	for _, g := range d.Groups {
		if seen[g.Key] {
			t.Errorf("duplicate key %s", g.Key)
		}
		seen[g.Key] = true
		if g.Labels.VI == "" || g.Labels.EN == "" {
			t.Errorf("%s: missing label", g.Key)
		}
		if !parents[g.Parent] {
			t.Errorf("%s: unknown parent %s", g.Key, g.Parent)
		}
		switch g.Unit {
		case "g", "ml", "m", "item", "source":
		default:
			t.Errorf("%s: canonical unit %q is not language neutral", g.Key, g.Unit)
		}
		if (g.Unit == "item") != (g.CountUnit != "") {
			t.Errorf("%s: count unit %q with canonical unit %s", g.Key, g.CountUnit, g.Unit)
		}
	}
}

func TestLookupAndLabels(t *testing.T) {
	for _, k := range []string{"sua_tuoi", "sua-tuoi", " SUA_TUOI "} {
		if !Has(k) {
			t.Fatalf("Has(%q) = false", k)
		}
	}
	if Label("sua_bot", "vi") != "Sữa bột" || Label("sua-bot", "en") != "Milk powder" {
		t.Fatalf("labels: %q %q", Label("sua_bot", "vi"), Label("sua-bot", "en"))
	}
	if Label("khong-co", "vi") != "" || LabelsOf("khong-co") != nil {
		t.Fatal("unknown key must have no label")
	}
	if u, ok := DefaultUnit("trung_ga"); !ok || u != domain.UnitItem {
		t.Fatalf("trung_ga unit %v", u)
	}
	if _, ok := DefaultUnit("nuoc_giat"); ok {
		t.Fatal("nuoc_giat keeps the source dimension")
	}
}

// 3.1 mục 4.2: gõ "dầu g" gợi ý các nhóm dầu gội, không gọi AI.
func TestSearch(t *testing.T) {
	got := Search("dau g", 5)
	if len(got) == 0 || got[0].Key != "dau-goi" {
		t.Fatalf("search: %+v", got)
	}
	for _, g := range got {
		if g.Key == "dau-an" {
			t.Fatal("dầu ăn should not match 'dau g'")
		}
	}
	if en := Search("shampoo", 3); len(en) == 0 || en[0].Key != "dau-goi" {
		t.Fatalf("english search: %+v", en)
	}
	// Bản 1.3: hàng Mỹ tìm được bằng tên tiếng Anh.
	for q, want := range map[string]string{"peanut butter": "peanut-butter", "cat litter": "cat-litter", "frozen pizza": "frozen-pizza", "tortillas": "tortillas"} {
		if got := Search(q, 1); len(got) == 0 || got[0].Key != want {
			t.Errorf("Search(%q) = %+v, want %s", q, got, want)
		}
	}
	if len(Search("", 5)) != 0 {
		t.Fatal("empty query")
	}
}

func TestBrand(t *testing.T) {
	for in, want := range map[string]string{"COCA COLA": "Coca-Cola", "p/s": "P/S", "omo": "OMO", "th true milk": "TH true MILK"} {
		if got, ok := Brand(in); !ok || got != want {
			t.Errorf("Brand(%q) = %q, %v", in, got, ok)
		}
	}
	if _, ok := Brand("unknown brand"); ok {
		t.Fatal("unknown brand")
	}
}

func TestSpendingCategoryCoversEveryParent(t *testing.T) {
	for _, p := range All().Parents {
		if spendingByParent[p.Key] == "" {
			t.Errorf("parent %s has no spending category", p.Key)
		}
	}
	if got := SpendingCategory("sua_tuoi"); got != "sua" {
		t.Errorf("sua_tuoi → %q, want sua", got)
	}
	for k, want := range map[string]string{"frozen-pizza": "do-dong-lanh", "peanut-butter": "do-kho", "dry-dog-food": "thu-cung", "pain-relievers": "thuoc", "bacon": "tuoi-song", "batteries": "nha-cua", "beer": "do-uong"} {
		if got := SpendingCategory(k); got != want {
			t.Errorf("%s → %q, want %s", k, got, want)
		}
	}
	if got := SpendingCategory("khong-co"); got != "" {
		t.Errorf("unknown key → %q", got)
	}
}

func TestEveryGroupActiveByDefault(t *testing.T) {
	n := 0
	for _, k := range Keys() {
		if g, _ := Lookup(k); !g.Auto {
			n++
		}
	}
	if n != 863 {
		t.Fatalf("active keys = %d, want 863", n)
	}
}

// Bản 1.3: từ điển thương hiệu có hàng Mỹ, không trùng khóa (trùng thì brand sau đè brand trước).
func TestBrandDictionaryUS(t *testing.T) {
	seen := map[string]string{}
	for _, b := range brandNames {
		k := brandKey(b)
		if old, ok := seen[k]; ok {
			t.Errorf("brand %q trùng khóa với %q", b, old)
		}
		seen[k] = b
	}
	for in, want := range map[string]string{"KELLOGGS": "Kellogg's", "MR CLEAN": "Mr. Clean", "chips ahoy": "Chips Ahoy!", "hills science diet": "Hill's Science Diet"} {
		if got, ok := Brand(in); !ok || got != want {
			t.Errorf("Brand(%q) = %q, %v; want %q", in, got, ok, want)
		}
	}
}

// Bản 1.4: biến thể là tên gọi khác của nhóm cũ, nhóm mới tìm được, cờ quyền mua đủ cho mọi nhóm.
func TestTaxonomy14(t *testing.T) {
	for q, want := range map[string]string{"basmati": "gao", "purple shampoo": "dau-goi", "eye cream": "eye-cream",
		"magnesium": "magnesium-supplements", "interdental": "interdental-brushes", "clumping cat litter": "cat-litter"} {
		if got := Search(q, 1); len(got) == 0 || got[0].Key != want {
			t.Errorf("Search(%q) = %+v, want %s", q, got, want)
		}
	}
	for _, k := range []string{"basmati-rice", "purple-shampoo", "electric-toothbrush-heads-replacement"} {
		if _, ok := Lookup(k); ok {
			t.Errorf("%s should be an alias, not a group", k)
		}
	}
	perms := map[string]bool{PermStandard: true, PermHealthReview: true, PermOTCReview: true, PermWellnessReview: true, PermAgeRestricted: true}
	behaviors := map[string]bool{"replenishment": true, "replacement": true, "mixed": true, "intent": true}
	for _, g := range All().Groups {
		if !perms[g.Permission] || !behaviors[g.Behavior] {
			t.Errorf("%s: permission %q behavior %q", g.Key, g.Permission, g.Behavior)
		}
	}
	if g, _ := Lookup("beer"); g.Permission != PermAgeRestricted {
		t.Errorf("beer permission %q", g.Permission)
	}
	if g, _ := Lookup("magnesium-supplements"); !g.NeedsReview() {
		t.Error("supplements need review")
	}
	if g, _ := Lookup("gao"); g.NeedsReview() || g.Permission != PermStandard {
		t.Errorf("gao permission %q", g.Permission)
	}
}
