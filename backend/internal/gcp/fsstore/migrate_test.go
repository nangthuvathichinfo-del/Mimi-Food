package fsstore

import "testing"

func TestMigrationsOrdered(t *testing.T) {
	for i, m := range migrations {
		if m.Version != i+1 || m.Name == "" {
			t.Fatalf("bước %d: Version phải là %d và có tên, got %+v", i, i+1, m)
		}
	}
	if SchemaVersion != len(migrations) {
		t.Fatalf("SchemaVersion=%d", SchemaVersion)
	}
}

func TestPendingMigrations(t *testing.T) {
	if got := pendingMigrations(0); len(got) != len(migrations) {
		t.Fatalf("tài liệu cũ chạy mọi bước, got %d", len(got))
	}
	if got := pendingMigrations(SchemaVersion); len(got) != 0 {
		t.Fatalf("đã ở bản mới thì không chạy gì, got %d", len(got))
	}
	if got := pendingMigrations(SchemaVersion + 5); len(got) != 0 {
		t.Fatalf("dữ liệu mới hơn code (sau khi quay lại bản cũ) thì để nguyên, got %d", len(got))
	}
}

func TestRestoreEnglishName(t *testing.T) {
	m := map[string]any{"name": "Sữa tươi Horizon", "original_name": "Horizon Organic Whole Milk", "source_language": "en", "group_key": "sua-tuoi"}
	tr, ok := restoreEnglishName(m)
	if !ok || tr != "Sữa tươi Horizon" || m["name"] != "Horizon Organic Whole Milk" || m["original_name"] != "" || m["name_norm"] != "horizon organic whole milk" {
		t.Fatalf("%v %q %+v", ok, tr, m)
	}
	if _, ok := restoreEnglishName(m); ok {
		t.Fatal("chạy lại không đổi gì")
	}
	vi := map[string]any{"name": "Fresh milk", "original_name": "Sữa tươi TH", "source_language": "vi"}
	if _, ok := restoreEnglishName(vi); ok {
		t.Fatal("bill tiếng Việt dịch sang tiếng Anh giữ nguyên")
	}
}
