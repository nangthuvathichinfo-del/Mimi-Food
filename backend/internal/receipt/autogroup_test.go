package receipt

import (
	"context"
	"testing"

	"github.com/smartlife-lab/mimi/backend/internal/taxonomy"
)

type fakeGroups struct{ put []taxonomy.Group }

func (f *fakeGroups) PutGroup(_ context.Context, g taxonomy.Group) (taxonomy.Group, error) {
	f.put = append(f.put, g)
	return g, nil
}

// Patch 0027: món không hợp nhóm nào thì Mimi tạo nhóm theo quy tắc chuẩn hóa, món vào My Items.
func TestReadAutoGroup(t *testing.T) {
	pg := Page{Store: "Target", PurchasedOn: "2026-11-14", Currency: "USD", Lines: []PageLine{
		{RawName: "SCOTCH LINT ROLLER 3PK", Brand: "Scotch", ProductName: "Lint roller", Qty: 1, Amount: "6.99", GroupKey: "khac",
			NewGroup: &taxonomy.Proposal{LabelEN: "Lint rollers", LabelVI: "Cây lăn bụi", Parent: "laundry", Measurement: "count", CountUnit: "roll"}},
		{RawName: "BASMATI RICE 2LB", Qty: 1, Amount: "4.99", GroupKey: "khac",
			NewGroup: &taxonomy.Proposal{LabelEN: "Basmati rice", Parent: "rice-grains", Measurement: "mass"}},
		{RawName: "TIDE PODS 42CT", Qty: 1, Amount: "13.99", GroupKey: "khac",
			NewGroup: &taxonomy.Proposal{LabelEN: "Tide pods 42 ct", Parent: "laundry", Measurement: "count"}},
	}}
	groups := &fakeGroups{}
	s := newSvc(t, &fakeReader{fn: func(int) (Page, error) { return pg, nil }}, &fakeQuota{}, &fakeStore{})
	s.groups = groups
	s.fx = fakeFX{rates: map[string]string{"USD": "25000"}}
	d, err := s.Read(context.Background(), owner, "r-auto", "en", []Image{{jpeg, "image/jpeg"}})
	if err != nil {
		t.Fatal(err)
	}
	if g := d.Lines[0].GroupKey; g != "lint-rollers" || !taxonomy.Has(g) || len(groups.put) != 1 {
		t.Fatalf("new group %q saved %d", g, len(groups.put))
	}
	if d.Lines[0].NeedsReview && contains(d.Lines[0].ReviewReasons, "missing_group") {
		t.Fatalf("reasons %v", d.Lines[0].ReviewReasons)
	}
	if g := d.Lines[1].GroupKey; g != "gao" { // tên gọi khác của nhóm có sẵn: không tạo nhóm mới
		t.Fatalf("basmati → %q", g)
	}
	if g := d.Lines[2].GroupKey; g != "" || !contains(d.Lines[2].ReviewReasons, "missing_group") {
		t.Fatalf("bad proposal → %q %v", g, d.Lines[2].ReviewReasons)
	}
}

func contains(ss []string, s string) bool {
	for _, x := range ss {
		if x == s {
			return true
		}
	}
	return false
}
