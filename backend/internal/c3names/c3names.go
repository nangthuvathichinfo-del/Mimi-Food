// Package c3names dựng danh mục tên sản phẩm chuẩn hóa từ Channel3 (chốt 14/11/2026).
//
// Mục đích chỉ là chuẩn hóa tên: không lấy giá. Mỗi nhóm trong taxonomy được tra bằng nhãn
// tiếng Anh (một lượt search trả tối đa 30 sản phẩm). Tên được chuẩn hóa bằng đúng quy tắc
// đọc hóa đơn (domain.NormalizeProductName, từ điển thương hiệu), rồi xếp lại vào nhóm theo
// nhãn để đếm sản phẩm nào không vào nhóm nào: đó là chỗ taxonomy còn thiếu.
//
// Job chạy nhiều lần, mỗi lần tối đa MaxSearches lượt, và chạy tiếp từ chỗ dừng.
package c3names

import (
	"context"
	"errors"
	"log/slog"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/smartlife-lab/mimi/backend/internal/channel3"
	"github.com/smartlife-lab/mimi/backend/internal/domain"
	"github.com/smartlife-lab/mimi/backend/internal/taxonomy"
)

// Source là nơi tra sản phẩm (channel3.Client).
type Source interface {
	Catalog(ctx context.Context, query, pageToken string) (channel3.CatalogPage, error)
}

// Name là một tên sản phẩm đã chuẩn hóa. Key = ProductKey (slug của thương hiệu + tên).
type Name struct {
	Key        string    `firestore:"-"`
	Name       string    `firestore:"name"`  // thương hiệu + tên, không quy cách, không quảng cáo
	Brand      string    `firestore:"brand"` // cách viết chuẩn theo từ điển nếu có
	Product    string    `firestore:"product"`
	Title      string    `firestore:"title"` // tên gốc Channel3
	Size       string    `firestore:"size,omitempty"`
	GroupKey   string    `firestore:"group_key"`   // nhóm đã dùng để tra
	FitGroup   string    `firestore:"fit_group"`   // nhóm xếp được theo nhãn; "" là không vào nhóm nào
	C3Category string    `firestore:"c3_category"` // danh mục của Channel3
	C3ID       string    `firestore:"c3_id"`
	Source     string    `firestore:"source"`
	AddedAt    time.Time `firestore:"added_at"`
}

// Progress là trạng thái job, lưu sau mỗi lần chạy để lần sau chạy tiếp.
type Progress struct {
	Group     int            `firestore:"group"` // chỉ số nhóm kế tiếp trong taxonomy.Keys()
	Page      int            `firestore:"page"`  // số trang đã tra của nhóm đang dở
	Token     string         `firestore:"token"`
	Searches  int            `firestore:"searches"` // tổng lượt Channel3 đã dùng
	Names     int            `firestore:"names"`    // tổng tên đã ghi
	NoGroup   int            `firestore:"no_group"` // tên không vào nhóm nào
	Misses    map[string]int `firestore:"misses"`   // theo nhóm tra: số tên không vào nhóm nào
	Done      bool           `firestore:"done"`
	UpdatedAt time.Time      `firestore:"updated_at"`
}

// Store lưu danh mục và tiến độ.
type Store interface {
	NamesProgress(ctx context.Context) (Progress, error)
	SaveNamesProgress(ctx context.Context, p Progress) error
	PutCatalogNames(ctx context.Context, names []Name) error
}

// Options: MaxSearches là trần lượt của lần chạy này (chạy thử: 100). PagesPerGroup: số trang
// mỗi nhóm (mặc định 1, tức 30 sản phẩm; 500 nhóm khoảng 10.000 tên sau khi bỏ trùng).
type Options struct {
	MaxSearches   int
	PagesPerGroup int
	Now           func() time.Time
	Log           *slog.Logger
}

// Result tóm tắt một lần chạy.
type Result struct {
	Searches, Names, NoGroup int
	Done, OutOfBudget        bool
	Progress                 Progress
}

// Run tra tiếp từ chỗ dừng cho tới khi hết trần lượt, hết lượt trong ngày hoặc hết nhóm.
func Run(ctx context.Context, src Source, st Store, o Options) (Result, error) {
	if o.Now == nil {
		o.Now = time.Now
	}
	if o.PagesPerGroup <= 0 {
		o.PagesPerGroup = 1
	}
	p, err := st.NamesProgress(ctx)
	if err != nil {
		return Result{}, err
	}
	if p.Misses == nil {
		p.Misses = map[string]int{}
	}
	groups := taxonomy.Keys()
	var res Result
	save := func() error {
		p.Done = p.Group >= len(groups)
		p.UpdatedAt = o.Now()
		res.Done, res.Progress = p.Done, p
		return st.SaveNamesProgress(ctx, p)
	}
	for p.Group < len(groups) && (o.MaxSearches <= 0 || res.Searches < o.MaxSearches) {
		g := groups[p.Group]
		page, err := src.Catalog(ctx, taxonomy.Label(g, "en"), p.Token)
		if errors.Is(err, channel3.ErrBudget) {
			res.OutOfBudget = true
			break
		}
		if err != nil {
			_ = save()
			return res, err
		}
		res.Searches++
		p.Searches++
		names := Normalize(page.Products, g, o.Now())
		if len(names) > 0 {
			if err := st.PutCatalogNames(ctx, names); err != nil {
				_ = save()
				return res, err
			}
		}
		for _, n := range names {
			if n.FitGroup == "" {
				res.NoGroup++
				p.NoGroup++
				p.Misses[g]++
			}
		}
		res.Names += len(names)
		p.Names += len(names)
		p.Page++
		if page.Next != "" && p.Page < o.PagesPerGroup {
			p.Token = page.Next
		} else {
			p.Group, p.Page, p.Token = p.Group+1, 0, ""
		}
		if res.Searches%10 == 0 {
			if err := save(); err != nil {
				return res, err
			}
		}
	}
	if err := save(); err != nil {
		return res, err
	}
	if o.Log != nil {
		o.Log.InfoContext(ctx, "c3-names run", "searches", res.Searches, "names", res.Names, "no_group", res.NoGroup,
			"total_searches", p.Searches, "total_names", p.Names, "total_no_group", p.NoGroup, "next_group", p.Group,
			"groups", len(groups), "done", p.Done, "out_of_budget", res.OutOfBudget, "top_misses", TopMisses(p.Misses, 20))
	}
	return res, nil
}

// Normalize chuẩn hóa tên các sản phẩm của một trang; bỏ trùng trong trang theo ProductKey.
func Normalize(ps []channel3.CatalogProduct, group string, now time.Time) []Name {
	seen := map[string]bool{}
	var out []Name
	for _, pr := range ps {
		n := domain.NormalizeProductName(pr.Title, pr.Brand, pr.Title, taxonomy.Brand)
		if n.ProductKey == "" || n.ProductName == "" || seen[n.ProductKey] {
			continue
		}
		key := n.ProductKey
		if len(key) > 200 {
			key = key[:200]
		}
		seen[n.ProductKey] = true
		out = append(out, Name{
			Key: key, Name: n.DetailName, Brand: n.Brand, Product: n.ProductName, Title: pr.Title, Size: pr.Size,
			GroupKey: group, FitGroup: Fit(pr.Title, group), C3Category: pr.Category, C3ID: pr.ID, Source: "channel3", AddedAt: now,
		})
	}
	return out
}

type labelWords struct {
	key   string
	words []string
}

var groupWords = func() []labelWords {
	var out []labelWords
	for _, g := range taxonomy.All().Groups {
		if !g.Active {
			continue
		}
		for _, l := range append([]string{g.Labels.EN}, g.Aliases...) {
			if w := words(l); len(w) > 0 {
				out = append(out, labelWords{g.Key, w})
			}
		}
	}
	return out
}()

// Fit xếp một tên sản phẩm vào nhóm có nhãn tiếng Anh (hoặc tên gọi khác) xuất hiện liền
// mạch trong tên. Tên Mỹ thường là "Hãng Loại hàng – Biến thể – Cỡ": có nhóm khớp ở phần trước
// dấu gạch đầu tiên thì chỉ xét phần đó, để biến thể ("Fresh mint", "Chocolate chip") không kéo
// sang nhóm khác. Nhóm đã dùng để tra (prefer) mà khớp thì lấy luôn; không thì lấy cụm nhiều chữ
// hơn, bằng nhau thì cụm đứng sau (tiếng Anh đặt danh từ chính ở cuối: "Vitamin C facial serum"
// là serum). "" là không vào nhóm nào.
func Fit(title, prefer string) string {
	if head, _, ok := cutVariant(title); ok {
		if g := fitWords(words(head), prefer); g != "" {
			return g
		}
	}
	return fitWords(words(title), prefer)
}

// cutVariant tách tên ở dấu gạch ngăn đầu tiên (" – ", " — ", " - ").
func cutVariant(title string) (string, string, bool) {
	for _, sep := range []string{" – ", " — ", " - "} {
		if h, rest, ok := strings.Cut(title, sep); ok {
			return h, rest, true
		}
	}
	return title, "", false
}

func fitWords(tw []string, prefer string) string {
	best, bestEnd, bestN := "", -1, 0
	for _, g := range groupWords {
		end := phraseEnd(tw, g.words)
		if end < 0 {
			continue
		}
		if g.key == prefer {
			return g.key
		}
		n := len(g.words)
		if n > bestN || n == bestN && end > bestEnd {
			best, bestEnd, bestN = g.key, end, n
		}
	}
	return best
}

// phraseEnd: vị trí chữ cuối của lần xuất hiện sau cùng của cụm p trong t; -1 khi không có.
func phraseEnd(t, p []string) int {
	for i := len(t) - len(p); i >= 0; i-- {
		ok := true
		for j := range p {
			if t[i+j] != p[j] {
				ok = false
				break
			}
		}
		if ok {
			return i + len(p) - 1
		}
	}
	return -1
}

var stopWords = map[string]bool{"and": true, "the": true, "for": true, "with": true, "of": true, "a": true, "&": true}

// words: chữ thường, bỏ dấu câu và từ nối, bỏ "s"/"es" cuối để số nhiều khớp số ít.
func words(s string) []string {
	var out []string
	for _, f := range strings.FieldsFunc(strings.ToLower(s), func(r rune) bool {
		return !(r >= 'a' && r <= 'z' || r >= '0' && r <= '9')
	}) {
		if stopWords[f] { // giữ chữ một ký tự: "Vitamin C" khác "Vitamin D"
			continue
		}
		out = append(out, stem(f))
	}
	return out
}

func stem(w string) string {
	switch {
	case strings.HasSuffix(w, "ies") && len(w) > 4:
		return w[:len(w)-3] + "y"
	case strings.HasSuffix(w, "oes") || strings.HasSuffix(w, "ches") || strings.HasSuffix(w, "shes"):
		return w[:len(w)-2]
	case strings.HasSuffix(w, "s") && !strings.HasSuffix(w, "ss") && len(w) > 3:
		return w[:len(w)-1]
	}
	return w
}

// TopMisses: các nhóm có nhiều tên không vào nhóm nào nhất, dạng "nhóm=số".
func TopMisses(m map[string]int, n int) []string {
	type kv struct {
		k string
		v int
	}
	var all []kv
	for k, v := range m {
		all = append(all, kv{k, v})
	}
	sort.Slice(all, func(i, j int) bool {
		if all[i].v != all[j].v {
			return all[i].v > all[j].v
		}
		return all[i].k < all[j].k
	})
	var out []string
	for i := 0; i < len(all) && i < n; i++ {
		out = append(out, all[i].k+"="+strconv.Itoa(all[i].v))
	}
	return out
}
