package c3names

import (
	"context"
	"testing"
	"time"

	"github.com/smartlife-lab/mimi/backend/internal/channel3"
	"github.com/smartlife-lab/mimi/backend/internal/taxonomy"
)

type fakeSource struct {
	calls  []string
	budget int // số lượt còn trong ngày; < 0: không giới hạn
}

func (f *fakeSource) Catalog(_ context.Context, q, token string) (channel3.CatalogPage, error) {
	if f.budget == 0 {
		return channel3.CatalogPage{}, channel3.ErrBudget
	}
	f.budget--
	f.calls = append(f.calls, q+"|"+token)
	if q == "Peanut butter" && token == "" {
		return channel3.CatalogPage{Next: "p2", Products: []channel3.CatalogProduct{
			{ID: "1", Title: "Jif Creamy Peanut Butter, 16 oz Jar", Brand: "JIF"},
			{ID: "2", Title: "Jif Creamy Peanut Butter 16oz", Brand: "Jif"}, // trùng sau chuẩn hóa
			{ID: "3", Title: "PB2 Powdered Spread", Brand: "PB2"},           // không vào nhóm nào
		}}, nil
	}
	return channel3.CatalogPage{Products: []channel3.CatalogProduct{{ID: q, Title: "Great Value " + q, Brand: "Great Value"}}}, nil
}

type memStore struct {
	p     Progress
	names map[string]Name
}

func (m *memStore) NamesProgress(context.Context) (Progress, error)       { return m.p, nil }
func (m *memStore) SaveNamesProgress(_ context.Context, p Progress) error { m.p = p; return nil }
func (m *memStore) PutCatalogNames(_ context.Context, ns []Name) error {
	for _, n := range ns {
		m.names[n.Key] = n
	}
	return nil
}

func TestFit(t *testing.T) {
	for title, want := range map[string]string{
		"Jif Creamy Peanut Butter, 16 oz":    "peanut-butter",
		"Purina Cat Chow Dry Cat Food 15 lb": "dry-cat-food",
		"Tidy Cats Clumping Cat Litter":      "cat-litter",
		"DiGiorno Rising Crust Frozen Pizza": "frozen-pizza",
		"Mission Flour Tortillas 10 ct":      "tortillas",
		"Zzz Unknown Gadget":                 "",
	} {
		if got := Fit(title, ""); got != want {
			t.Errorf("Fit(%q) = %q, want %q", title, got, want)
		}
	}
	// Nhóm đã dùng để tra được ưu tiên khi cũng khớp.
	if got := Fit("Land O Lakes Butter", "bo-sua"); got != "bo-sua" {
		t.Errorf("prefer: %q", got)
	}
}

func TestRunResumesWithinLimits(t *testing.T) {
	ctx := context.Background()
	groups := taxonomy.Keys()
	start := 0
	for i, g := range groups {
		if g == "peanut-butter" {
			start = i
		}
	}
	st := &memStore{p: Progress{Group: start}, names: map[string]Name{}}
	src := &fakeSource{budget: -1}
	now := func() time.Time { return time.Date(2026, 11, 14, 0, 0, 0, 0, time.UTC) }
	res, err := Run(ctx, src, st, Options{MaxSearches: 3, PagesPerGroup: 2, Now: now})
	if err != nil {
		t.Fatal(err)
	}
	// peanut-butter: 2 trang (trang 2 qua page_token), rồi nhóm kế tiếp: đúng 3 lượt.
	if res.Searches != 3 || len(src.calls) != 3 || src.calls[0] != "Peanut butter|" || src.calls[1] != "Peanut butter|p2" {
		t.Fatalf("%+v %v", res, src.calls)
	}
	n, ok := st.names["jif-creamy-peanut-butter"]
	if !ok || n.Brand != "Jif" || n.FitGroup != "peanut-butter" || n.GroupKey != "peanut-butter" {
		t.Fatalf("%+v %v", n, st.names)
	}
	if st.p.Group != start+2 || st.p.Page != 0 || st.p.Searches != 3 || st.p.NoGroup < 1 || st.p.Misses["peanut-butter"] < 1 {
		t.Fatalf("progress %+v", st.p)
	}
	// Hết lượt trong ngày: dừng êm, giữ tiến độ, lần sau chạy tiếp.
	src.budget = 0
	res, err = Run(ctx, src, st, Options{MaxSearches: 100, Now: now})
	if err != nil || !res.OutOfBudget || res.Searches != 0 || st.p.Searches != 3 {
		t.Fatalf("%v %+v", err, res)
	}
}

// File "Mimi Channel3 danh mục 2000 sản phẩm" (14/11): tên gọi khác vẫn vào đúng nhóm có sẵn.
func TestFitAliases(t *testing.T) {
	for title, want := range map[string]string{
		"Dawn Dish soap – Original – 19.4 fl oz":                   "nuoc-rua-chen",
		"Cascade Dishwasher detergent – Fresh – 62 ct":             "vien-rua-chen",
		"Tide Laundry detergent pods – Original – 16 ct":           "vien-giat",
		"Pampers Size 3 diapers – Swaddlers – 84 ct":               "ta-dan",
		"Huggies Training / pull-on diapers – Size 3T-4T – 22 ct":  "ta-quan",
		"Bounty Paper towels – Select-A-Size – 6 rolls":            "giay-bep",
		"Centrum Vitamin D supplement – 1000 IU – 100 ct":          "vitamin-d",
		"Purina ONE Adult dry dog food – Chicken & Rice – 16.5 lb": "dry-dog-food",
	} {
		if got := Fit(title, ""); got != want {
			t.Errorf("Fit(%q) = %q, want %q", title, got, want)
		}
	}
}

// Bản 1.4: biến thể sau dấu gạch không kéo tên sang nhóm khác; nhóm mới của file 1000 nhóm.
func TestFitVariantAndNewGroups(t *testing.T) {
	for title, want := range map[string]string{
		"Crest Everyday toothpaste – Fresh mint – 8 oz":               "kem-danh-rang",
		"Nature Valley Snack/granola bars – Chocolate chip – 12 bars": "granola-bars",
		"Oral-B Electric brush heads – Sensitive – 2 ct":              "electric-toothbrush-replacement-heads",
		"Waterpik Water flosser tips – Classic – 4 ct":                "water-flosser-replacement-tips",
		"Nature Made Magnesium supplement – 250 mg – 60 ct":           "magnesium-supplements",
		"Lundberg Basmati Rice, 2 lb":                                 "gao",
	} {
		if got := Fit(title, ""); got != want {
			t.Errorf("Fit(%q) = %q, want %s", title, got, want)
		}
	}
}

func TestFitScentBooster(t *testing.T) {
	if got := Fit("Downy Unstopables Scent booster beads – Fresh – 13.4 oz", ""); got != "scent-booster" {
		t.Fatalf("got %q", got)
	}
}
