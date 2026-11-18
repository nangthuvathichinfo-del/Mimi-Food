package plan

import "testing"

// Món thêm thẳng vào Plan phải có danh mục để Channel3 tra giá (lỗi 4).
func TestCategoryFor(t *testing.T) {
	for name, want := range map[string]string{
		"Pampers diapers size 3":   "me-be",
		"Head & Shoulders shampoo": "ve-sinh",
		"Dawn dish soap":           "hoa-pham",
		"Colgate toothpaste":       "ve-sinh",
		"Tide laundry detergent":   "hoa-pham",
	} {
		if got := categoryFor("custom-x", name); got != want {
			t.Errorf("categoryFor(%q) = %q, muốn %q", name, got, want)
		}
	}
}
