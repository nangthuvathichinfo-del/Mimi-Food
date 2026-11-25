// Package nutrition là nguồn dinh dưỡng của Mimi Food Intelligence (#BuildHybridAI 2026):
// proxy USDA FoodData Central (FDC) và bộ tính dinh dưỡng theo gram.
//
// Luật (theo tài liệu bàn giao 17/11/2026):
//   - USDA là cơ sở dữ liệu, không phải AI. Số liệu chỉ lấy từ FDC; thiếu thì báo thiếu, không đổi thành 0.
//   - Khóa API chỉ ở server (secret usda-fdc-api-key), gửi qua header X-Api-Key, không bao giờ ghi log URL có khóa.
//   - Chất dinh dưỡng ánh xạ theo mã (nutrient id), không theo vị trí hay tên.
//   - Không tự lấy kết quả đầu tiên: xếp hạng ứng viên (Foundation / SR Legacy trước, khớp raw/cooked),
//     người dùng xác nhận ở màn Review Ingredients.
package nutrition

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"
)

// DefaultBaseURL là API FDC v1.
const DefaultBaseURL = "https://api.nal.usda.gov/fdc/v1"

// Mã chất dinh dưỡng FDC (nutrient.id). Energy có ba cách ghi; kJ (1062) không bao giờ dùng làm kcal.
const (
	NutrientEnergyKcal     = 1008
	NutrientEnergyAtwaterG = 2047 // Energy (Atwater General Factors), kcal — Foundation foods
	NutrientEnergyAtwaterS = 2048 // Energy (Atwater Specific Factors), kcal
	NutrientProtein        = 1003
	NutrientFat            = 1004
	NutrientCarbDiff       = 1005 // Carbohydrate, by difference
)

// Key là tên chất dinh dưỡng Mimi dùng trong API.
type Key string

const (
	Kcal    Key = "kcal"
	Protein Key = "protein_g"
	Carbs   Key = "carbs_g"
	Fat     Key = "fat_g"
)

// Keys theo thứ tự hiển thị.
var Keys = []Key{Kcal, Protein, Carbs, Fat}

// Lỗi của nguồn FDC; tầng HTTP đổi sang mã apperr.
var (
	ErrNotFound    = errors.New("nutrition: food not found")
	ErrRateLimited = errors.New("nutrition: USDA rate limit reached")
	ErrBadKey      = errors.New("nutrition: USDA API key rejected")
	ErrUpstream    = errors.New("nutrition: USDA unavailable")
)

// Candidate là một kết quả tìm kiếm.
type Candidate struct {
	FDCID       int64       `json:"fdc_id"`
	Description string      `json:"description"`
	DataType    string      `json:"data_type"`
	Brand       string      `json:"brand,omitempty"`
	Per100g     Per100g     `json:"per_100g"`
	Missing     []Key       `json:"missing"`
	Score       int         `json:"score"`
	EnergyFrom  *EnergyFrom `json:"energy_from,omitempty"`
	// SavedAt: có khi kết quả lấy từ bản sao đã lưu (USDA đang lỗi), là thời điểm lưu.
	SavedAt string `json:"saved_at,omitempty"`
}

// Per100g: giá trị trên 100 g. Vắng khóa = USDA không có số liệu đó.
type Per100g map[Key]float64

// EnergyFrom ghi kcal lấy từ mã nào (minh bạch khi không có 1008).
type EnergyFrom struct {
	NutrientID int    `json:"nutrient_id"`
	Name       string `json:"name"`
}

// Food là chi tiết một bản ghi FDC đã chuẩn hóa về 100 g.
type Food struct {
	FDCID       int64       `json:"fdc_id"`
	Description string      `json:"description"`
	DataType    string      `json:"data_type"`
	Brand       string      `json:"brand,omitempty"`
	Per100g     Per100g     `json:"per_100g"`
	Missing     []Key       `json:"missing"`
	EnergyFrom  *EnergyFrom `json:"energy_from,omitempty"`
	Source      string      `json:"source"`
	RetrievedAt time.Time   `json:"retrieved_at"`
	// Saved: lấy từ bản sao đã lưu vì USDA đang lỗi; RetrievedAt là ngày lấy từ USDA.
	Saved bool `json:"saved,omitempty"`
}

// Client gọi FDC, có cache chi tiết theo fdcId.
type Client struct {
	Key     string
	BaseURL string
	HTTP    *http.Client
	TTL     time.Duration
	now     func() time.Time

	mu    sync.Mutex
	foods map[int64]cached
	found map[int64]cached // số liệu từ kết quả tìm kiếm gần đây: dự phòng khi /food/{id} lỗi hoặc chậm
	snap  Snapshot         // nil: không có bản sao dự phòng
}

type cached struct {
	f  Food
	at time.Time
}

// New tạo client; key rỗng trả nil (tắt tính năng dinh dưỡng).
func New(key string) *Client {
	key = strings.TrimSpace(key)
	if key == "" {
		return nil
	}
	return &Client{Key: key, BaseURL: DefaultBaseURL, HTTP: &http.Client{Timeout: 10 * time.Second}, TTL: 7 * 24 * time.Hour}
}

func (c *Client) clock() time.Time {
	if c.now != nil {
		return c.now()
	}
	return time.Now()
}

// Search tìm thực phẩm theo tên tiếng Anh. prep là "raw", "cooked" hoặc rỗng, dùng để xếp hạng.
func (c *Client) Search(ctx context.Context, query, prep string, pageSize int) ([]Candidate, error) {
	query = strings.TrimSpace(query)
	if query == "" {
		return nil, fmt.Errorf("nutrition: empty query")
	}
	if pageSize <= 0 || pageSize > 50 {
		pageSize = 15
	}
	query = usdaName(query)
	// Hai lượt: nguyên liệu cơ bản (Foundation, SR Legacy) riêng một lượt, vì khi trộn chung USDA hay
	// đẩy món chế biến (Survey/Branded: "Chicken roll", "Dirty rice") lên trước và đẩy nguyên liệu
	// cơ bản ra khỏi trang kết quả. Lượt 2 lấy Survey (FNDDS) và Branded cho món đóng gói / món Mỹ.
	var basic searchResponse
	if err := c.get(ctx, "/foods/search?"+searchQuery(query, pageSize, "Foundation", "SR Legacy"), &basic); err != nil {
		return c.searchFromSnapshot(ctx, query, prep, err)
	}
	var other searchResponse
	if err := c.get(ctx, "/foods/search?"+searchQuery(query, pageSize, "Survey (FNDDS)", "Branded"), &other); err != nil {
		other.Foods = nil // lượt phụ lỗi: vẫn trả nguyên liệu cơ bản
	}
	seen := map[int64]bool{}
	out := make([]Candidate, 0, len(basic.Foods)+len(other.Foods))
	for _, f := range append(basic.Foods, other.Foods...) {
		if seen[f.FDCID] {
			continue
		}
		seen[f.FDCID] = true
		per, from := fromSearch(f.FoodNutrients)
		out = append(out, Candidate{
			FDCID: f.FDCID, Description: f.Description, DataType: f.DataType, Brand: f.BrandOwner,
			Per100g: per, Missing: missing(per), EnergyFrom: from,
		})
	}
	c.rememberFound(out)
	ranked := Rank(out, query, prep)
	if c.snap != nil && len(ranked) > 0 {
		_ = c.snap.PutSearch(ctx, SearchKey(query, prep), ranked, c.clock().UTC()) // lưu bản sao, lỗi thì bỏ qua
	}
	return ranked, nil
}

func searchQuery(query string, pageSize int, dataTypes ...string) string {
	q := url.Values{}
	q.Set("query", query)
	q.Set("pageSize", strconv.Itoa(pageSize))
	for _, d := range dataTypes {
		q.Add("dataType", d)
	}
	return q.Encode()
}

// rememberFound giữ số liệu của các bản ghi vừa tìm thấy (tối đa 2.000, trong TTL), cùng nguồn USDA.
func (c *Client) rememberFound(cs []Candidate) {
	now := c.clock()
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.found == nil || len(c.found) > 2000 {
		c.found = map[int64]cached{}
	}
	for _, x := range cs {
		c.found[x.FDCID] = cached{at: now, f: Food{
			FDCID: x.FDCID, Description: x.Description, DataType: x.DataType, Brand: x.Brand,
			Per100g: x.Per100g, Missing: x.Missing, EnergyFrom: x.EnergyFrom,
			Source: "USDA FoodData Central", RetrievedAt: now.UTC(),
		}}
	}
}

// foodFromSearch: /food/{id} lỗi tạm thời thì dùng số liệu của chính bản ghi đó lấy từ kết quả tìm kiếm.
func (c *Client) foodFromSearch(id int64, cause error) (Food, bool) {
	if !fallbackable(cause) {
		return Food{}, false
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	v, ok := c.found[id]
	if !ok || c.clock().Sub(v.at) > c.TTL {
		return Food{}, false
	}
	return v.f, true
}

// Food đọc chi tiết theo fdcId (có cache).
func (c *Client) Food(ctx context.Context, id int64) (Food, error) {
	if id <= 0 {
		return Food{}, ErrNotFound
	}
	c.mu.Lock()
	if v, ok := c.foods[id]; ok && c.clock().Sub(v.at) < c.TTL {
		c.mu.Unlock()
		return v.f, nil
	}
	c.mu.Unlock()

	var raw detailResponse
	if err := c.get(ctx, "/food/"+strconv.FormatInt(id, 10), &raw); err != nil {
		if f, ok := c.foodFromSearch(id, err); ok {
			return f, nil
		}
		return c.foodFromSnapshot(ctx, id, err)
	}
	per, from := fromDetail(raw.FoodNutrients)
	f := Food{
		FDCID: raw.FDCID, Description: raw.Description, DataType: raw.DataType, Brand: raw.BrandOwner,
		Per100g: per, Missing: missing(per), EnergyFrom: from,
		Source: "USDA FoodData Central", RetrievedAt: c.clock().UTC(),
	}
	c.mu.Lock()
	if c.foods == nil {
		c.foods = map[int64]cached{}
	}
	c.foods[id] = cached{f: f, at: c.clock()}
	c.mu.Unlock()
	if c.snap != nil {
		_ = c.snap.PutFood(ctx, f)
	}
	return f, nil
}

func (c *Client) get(ctx context.Context, path string, dst any) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, strings.TrimRight(c.BaseURL, "/")+path, nil)
	if err != nil {
		return err
	}
	req.Header.Set("X-Api-Key", c.Key)
	req.Header.Set("Accept", "application/json")
	resp, err := c.HTTP.Do(req)
	if err != nil {
		// Không đưa err (có thể chứa URL) ra ngoài nguyên văn; URL không chứa khóa vì khóa ở header.
		return fmt.Errorf("%w: %v", ErrUpstream, err)
	}
	defer resp.Body.Close()
	switch {
	case resp.StatusCode == http.StatusNotFound:
		return ErrNotFound
	case resp.StatusCode == http.StatusTooManyRequests:
		return ErrRateLimited
	case resp.StatusCode == http.StatusUnauthorized || resp.StatusCode == http.StatusForbidden:
		return ErrBadKey
	case resp.StatusCode >= 300:
		return fmt.Errorf("%w: status %d", ErrUpstream, resp.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, 8<<20))
	if err != nil {
		return fmt.Errorf("%w: %v", ErrUpstream, err)
	}
	if err := json.Unmarshal(body, dst); err != nil {
		return fmt.Errorf("%w: decode: %v", ErrUpstream, err)
	}
	return nil
}

// ---------------- JSON của FDC ----------------

type searchResponse struct {
	Foods []struct {
		FDCID         int64            `json:"fdcId"`
		Description   string           `json:"description"`
		DataType      string           `json:"dataType"`
		BrandOwner    string           `json:"brandOwner"`
		FoodNutrients []searchNutrient `json:"foodNutrients"`
	} `json:"foods"`
}

// Kết quả tìm kiếm: nutrientId / unitName / value, giá trị trên 100 g.
type searchNutrient struct {
	NutrientID   int      `json:"nutrientId"`
	NutrientName string   `json:"nutrientName"`
	UnitName     string   `json:"unitName"`
	Value        *float64 `json:"value"`
}

type detailResponse struct {
	FDCID         int64            `json:"fdcId"`
	Description   string           `json:"description"`
	DataType      string           `json:"dataType"`
	BrandOwner    string           `json:"brandOwner"`
	FoodNutrients []detailNutrient `json:"foodNutrients"`
}

// Chi tiết: nutrient.id / unitName / amount, giá trị trên 100 g (cả Branded).
type detailNutrient struct {
	Nutrient struct {
		ID       int    `json:"id"`
		Name     string `json:"name"`
		UnitName string `json:"unitName"`
	} `json:"nutrient"`
	Amount *float64 `json:"amount"`
}

type nv struct {
	id   int
	name string
	unit string
	val  float64
}

func fromSearch(ns []searchNutrient) (Per100g, *EnergyFrom) {
	xs := make([]nv, 0, len(ns))
	for _, n := range ns {
		if n.Value != nil {
			xs = append(xs, nv{n.NutrientID, n.NutrientName, n.UnitName, *n.Value})
		}
	}
	return normalize(xs)
}

func fromDetail(r []detailNutrient) (Per100g, *EnergyFrom) {
	xs := make([]nv, 0, len(r))
	for _, n := range r {
		if n.Amount != nil {
			xs = append(xs, nv{n.Nutrient.ID, n.Nutrient.Name, n.Nutrient.UnitName, *n.Amount})
		}
	}
	return normalize(xs)
}

// normalize chọn đúng mã và đúng đơn vị. Đơn vị sai (ví dụ kJ, mg) thì bỏ, để thành "thiếu".
func normalize(xs []nv) (Per100g, *EnergyFrom) {
	per := Per100g{}
	byID := map[int]nv{}
	for _, x := range xs {
		byID[x.id] = x
	}
	take := func(id int, unit string, k Key) {
		if x, ok := byID[id]; ok && strings.EqualFold(x.unit, unit) {
			per[k] = x.val
		}
	}
	take(NutrientProtein, "g", Protein)
	take(NutrientFat, "g", Fat)
	take(NutrientCarbDiff, "g", Carbs)
	var from *EnergyFrom
	for _, id := range []int{NutrientEnergyKcal, NutrientEnergyAtwaterG, NutrientEnergyAtwaterS} {
		if x, ok := byID[id]; ok && strings.EqualFold(x.unit, "kcal") {
			per[Kcal] = x.val
			from = &EnergyFrom{NutrientID: id, Name: x.name}
			break
		}
	}
	return per, from
}

func missing(p Per100g) []Key {
	out := []Key{}
	for _, k := range Keys {
		if _, ok := p[k]; !ok {
			out = append(out, k)
		}
	}
	return out
}

// Tên thường gọi (Mỹ) → cách USDA đặt tên, để không ghép nhầm: "bun" trong USDA là "Rolls, hamburger",
// còn tìm "bun" thì ra "Cinnamon buns, frosted". Chỉ đổi khi cả cụm khớp.
var usdaNames = map[string]string{
	"bun": "rolls hamburger", "buns": "rolls hamburger", "burger bun": "rolls hamburger", "hamburger bun": "rolls hamburger",
	"hot dog bun": "rolls hot dog",
	"beef patty":  "beef ground patty cooked", "burger patty": "beef ground patty cooked", "hamburger patty": "beef ground patty cooked",
	"fries": "potatoes french fried", "french fries": "potatoes french fried",
	"pulled pork": "pork shoulder cooked",
	"toast":       "bread toasted",
}

func usdaName(q string) string {
	if v, ok := usdaNames[strings.ToLower(strings.Join(strings.Fields(q), " "))]; ok {
		return v
	}
	return q
}
