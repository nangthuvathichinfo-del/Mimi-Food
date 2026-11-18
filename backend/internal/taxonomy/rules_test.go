package taxonomy

import "testing"

func TestResolveProposal(t *testing.T) {
	// Trùng nhóm có sẵn (số nhiều, hoa thường, tên gọi khác) thì dùng nhóm có sẵn.
	for label, want := range map[string]string{"toilet papers": "giay-ve-sinh", "Basmati Rice": "gao", "scent boosters": "scent-booster"} {
		g, existing, err := Resolve(Proposal{LabelEN: label, Parent: "laundry", Measurement: "mass"})
		if err != nil || !existing || g.Key != want {
			t.Errorf("%q → %+v %v %v, want %s", label, g.Key, existing, err, want)
		}
	}
	g, existing, err := Resolve(Proposal{LabelEN: "  lint ROLLERS ", LabelVI: "cây lăn bụi quần áo", Parent: "laundry", Measurement: "count", CountUnit: "roll"})
	if err != nil || existing || g.Key != "lint-rollers" || g.Labels.EN != "Lint rollers" || g.Labels.VI != "Cây lăn bụi quần áo" ||
		g.Unit != "item" || g.CountUnit != "roll" || g.Permission != PermStandard || !g.Auto {
		t.Fatalf("%+v %v %v", g, existing, err)
	}
	if g, _, _ := Resolve(Proposal{LabelEN: "Ear drops", Parent: "medicine-first-aid", Measurement: "volume"}); g.Permission != PermOTCReview || g.Unit != "ml" {
		t.Errorf("ear drops %+v", g)
	}
	for _, bad := range []Proposal{
		{LabelEN: "Tide pods 42 ct", Parent: "laundry", Measurement: "count"}, // số
		{LabelEN: "Tide detergent", Parent: "laundry", Measurement: "volume"}, // hãng
		{LabelEN: "Lint rollers", Parent: "khong-co", Measurement: "count"},   // nhóm cha lạ
		{LabelEN: "Lint rollers", Parent: "laundry", Measurement: "weird"},    // đơn vị lạ
		{LabelEN: "x", Parent: "laundry", Measurement: "mass"},
	} {
		if _, _, err := Resolve(bad); err == nil {
			t.Errorf("%+v should be rejected", bad)
		}
	}
}

func TestAddAndFetch(t *testing.T) {
	g, _, err := Resolve(Proposal{LabelEN: "Shoe insoles", Parent: "home-essentials", Measurement: "count"})
	if err != nil {
		t.Fatal(err)
	}
	if Has(g.Key) {
		t.Fatal("not added yet")
	}
	if !Add(g) || Add(g) {
		t.Fatal("add once")
	}
	if !Has("shoe-insoles") || Label("shoe-insoles", "en") != "Shoe insoles" || SpendingCategory("shoe-insoles") != "nha-cua" {
		t.Fatal("added group not visible")
	}
	if got := Search("insoles", 1); len(got) != 1 || got[0].Key != "shoe-insoles" {
		t.Fatalf("search %+v", got)
	}
	calls := 0
	SetFetcher(func(key string) (Group, bool) {
		calls++
		if key == "cup-lids" {
			return Group{Key: "cup-lids", Parent: "home-essentials", Labels: Labels{EN: "Cup lids", VI: "Cup lids"}, Measurement: MeasureCount, Unit: "item", CountUnit: "piece"}, true
		}
		return Group{}, false
	})
	defer SetFetcher(nil)
	if !Has("cup-lids") || !Has("cup-lids") || calls != 1 {
		t.Fatalf("fetch once, calls=%d", calls)
	}
	if Has("nothing-here") || Has("nothing-here") || calls != 2 {
		t.Fatalf("miss cached, calls=%d", calls)
	}
}
