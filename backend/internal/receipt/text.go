package receipt

import (
	"context"
	"errors"
	"fmt"
	"math"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/smartlife-lab/mimi/backend/internal/apperr"
	"github.com/smartlife-lab/mimi/backend/internal/authz"
	"github.com/smartlife-lab/mimi/backend/internal/domain"
	"github.com/smartlife-lab/mimi/backend/internal/taxonomy"
)

// ---------- Đọc hóa đơn hybrid: Gemini Nano đọc ảnh trên máy, máy chủ làm phần còn lại ----------
//
// #BuildHybridAI (29/11): khi máy người dùng có Gemini Nano, Nano đọc ảnh bill ra các dòng chữ
// (tên in trên bill, số lượng, đơn vị, tiền). App gửi CHỮ (không gửi ảnh) lên POST /receipts/read-text.
// Máy chủ coi chữ đó là dữ liệu người dùng nhập: kiểm tra giới hạn, rồi nhờ Gemini Cloud xếp nhóm
// và dịch tên bằng một lượt gọi chỉ có chữ (bước chữ khi có mạng đi Cloud), sau đó chạy đúng các
// bước cũ của Read: tự thêm nhóm, ghép trang, quy đổi tiền, giữ bản nháp. Bất kỳ lỗi nào ở đây thì
// app gửi ảnh lên POST /receipts/read như trước.

// TextLine là một dòng Nano đọc trên máy. Chỉ các field in trên bill, không có nhóm hay danh mục.
type TextLine struct {
	RawName string  `json:"raw_name"`
	Qty     float64 `json:"qty"`
	Unit    string  `json:"unit"`
	Amount  string  `json:"amount"`
}

// TextPage là kết quả Nano đọc một ảnh.
type TextPage struct {
	Store         string     `json:"store"`
	PurchasedOn   string     `json:"purchased_on"`
	Currency      string     `json:"currency"`
	TotalPrinted  string     `json:"total_printed"`
	DiscountTotal string     `json:"discount_total"`
	Lines         []TextLine `json:"lines"`
}

// LineClass là phần Cloud bổ sung cho một dòng: tách tên, quy cách, nhóm, danh mục, tên dịch.
// Cùng ý nghĩa với các field tương ứng của PageLine.
type LineClass struct {
	Brand        string
	ProductName  string
	PackageCount float64
	PackageSize  float64
	PackageUnit  string
	SourceLang   string
	Translated   string
	CategoryKey  string
	GroupKey     string
	NewGroup     *taxonomy.Proposal
}

// LineClassifier xếp nhóm cho các dòng đã đọc sẵn. Chỉ nhận chữ, không nhận ảnh. Phải trả đúng
// một LineClass cho mỗi dòng, cùng thứ tự; lỗi bọc ErrTransient / ErrAIRejected như Reader.
type LineClassifier interface {
	ClassifyLines(ctx context.Context, lines []TextLine, lang string) ([]LineClass, error)
}

// WithClassifier bật POST /receipts/read-text. Không có thì ReadText trả not_implemented.
func WithClassifier(c LineClassifier) Option {
	return func(s *Service) error { s.classifier = c; return nil }
}

// Giới hạn cho chữ từ máy người dùng (checklist bảo mật: dữ liệu client không được tin).
const (
	MaxTextPages     = 3  // Nano chỉ đọc bill tối đa 3 ảnh; dài hơn app gửi ảnh lên Cloud
	maxTextPageLines = 80 // một ảnh bill hiếm khi quá 40 dòng
	maxStoreRunes    = 80
	maxUnitRunes     = 16
	maxQty           = 10000
	classifyTimeout  = 30 * time.Second
)

var (
	amountRe   = regexp.MustCompile(`^-?[0-9][0-9.,]{0,17}$`)
	currencyRe = regexp.MustCompile(`^[A-Z]{3}$`)
)

// ReadBy: nơi đọc ảnh bill, app hiện nhãn "Đọc trên máy" / "Đọc bằng Cloud".
const (
	ReadByOnDevice = "on_device"
	ReadByCloud    = "cloud"
)

// ReadText dựng bản nháp từ các trang Nano đã đọc trên máy. Cùng hạn mức ngày với Read.
func (s *Service) ReadText(ctx context.Context, p authz.Principal, receiptID, lang, readBy string, pages []TextPage) (Draft, error) {
	// readBy: nơi đọc ảnh theo inferenceSource của Firebase AI Logic ở máy người dùng. Chỉ để hiện nhãn;
	// giá trị lạ thì coi là cloud (không bao giờ hiện "trên máy" khi không chắc).
	if readBy != ReadByOnDevice {
		readBy = ReadByCloud
	}
	if err := authz.Can(p, authz.ActionWriteReceipts); err != nil {
		return Draft{}, err
	}
	if s.classifier == nil {
		return Draft{}, apperr.New(apperr.CodeNotImplemented, "On-device receipt reading is not available.")
	}
	started := s.now()
	nLines := 0
	for _, pg := range pages {
		nLines += len(pg.Lines)
	}
	logRead := func(stage string, err error, extra ...any) {
		attrs := []any{"receipt_id", receiptID, "stage", stage, "read_by", readBy, "page_count", len(pages),
			"line_count", nLines, "duration_ms", s.now().Sub(started).Milliseconds()}
		if err != nil {
			attrs = append(attrs, "error_code", string(apperr.From(err).Code), "cause", err.Error())
		}
		s.log.InfoContext(ctx, "receipt read", append(attrs, extra...)...)
	}
	if !validID(receiptID) {
		err := apperr.New(apperr.CodeValidation, "Invalid receipt ID.").With("field", "receipt_id")
		logRead("validate", err)
		return Draft{}, err
	}
	clean, err := s.cleanTextPages(pages)
	if err != nil {
		logRead("validate", err)
		return Draft{}, err
	}

	if cached, err := s.drafts.Get(ctx, p.UID, receiptID); err != nil {
		s.log.WarnContext(ctx, "draft cache get failed", "err", err)
	} else if cached != nil {
		logRead("draft_cache", nil)
		return *cached, nil
	}

	day := domain.Today(s.now(), userLocation(p)).String()
	if err := s.quota.Reserve(ctx, p.UID, day, s.dailyLimit); err != nil {
		logRead("quota", err)
		return Draft{}, err
	}
	release := func() {
		relCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 3*time.Second)
		defer cancel()
		if rerr := s.quota.Release(relCtx, p.UID, day); rerr != nil {
			s.log.ErrorContext(ctx, "quota release failed", "err", rerr)
		}
	}

	full, err := s.classifyPages(ctx, clean, lang)
	if err != nil {
		release()
		logRead("gemini_classify", err)
		return Draft{}, err
	}
	s.autoGroups(ctx, full)
	d := s.merge(receiptID, full)
	d.ReadBy = readBy
	if len(d.Lines) == 0 {
		release()
		err := apperr.New(apperr.CodeNoItems, "No items found. Take a clearer photo.")
		logRead("merge", err)
		return Draft{}, err
	}
	if err := s.applyFX(ctx, &d); err != nil {
		release()
		logRead("fx", err)
		return Draft{}, err
	}
	if err := s.drafts.Put(ctx, p.UID, d); err != nil {
		s.log.WarnContext(ctx, "draft cache put failed", "err", err)
	}
	logRead("done", nil, "lines", len(d.Lines))
	return d, nil
}

// cleanTextPages kiểm tra và làm sạch chữ từ máy. Sai một chỗ là từ chối cả bill: Nano đọc sai
// thì app gửi ảnh lên Cloud đọc lại, tốt hơn là lưu số tiền lạ.
func (s *Service) cleanTextPages(pages []TextPage) ([]TextPage, error) {
	bad := func(field string) error {
		return apperr.New(apperr.CodeValidation, "The on-device reading is not valid.").With("field", field)
	}
	if len(pages) == 0 {
		return nil, bad("pages")
	}
	if len(pages) > MaxTextPages {
		return nil, apperr.New(apperr.CodeTooManyImages, fmt.Sprintf("On-device reading takes at most %d photos.", MaxTextPages)).With("limit", MaxTextPages)
	}
	total := 0
	out := make([]TextPage, 0, len(pages))
	for _, pg := range pages {
		if len(pg.Lines) > maxTextPageLines {
			return nil, bad("lines")
		}
		total += len(pg.Lines)
		if total > s.maxLines {
			return nil, bad("lines")
		}
		c := TextPage{
			Store:       truncateRunes(domain.CleanItemName(pg.Store), maxStoreRunes),
			PurchasedOn: strings.TrimSpace(pg.PurchasedOn),
			Currency:    strings.ToUpper(strings.TrimSpace(pg.Currency)),
		}
		if _, err := domain.ParseDate(c.PurchasedOn); err != nil {
			c.PurchasedOn = ""
		}
		if !currencyRe.MatchString(c.Currency) {
			c.Currency = ""
		}
		if t := strings.TrimSpace(pg.TotalPrinted); amountRe.MatchString(t) {
			c.TotalPrinted = t
		}
		if t := strings.TrimSpace(pg.DiscountTotal); amountRe.MatchString(t) {
			c.DiscountTotal = t
		}
		for _, l := range pg.Lines {
			name := domain.CleanItemName(l.RawName)
			if name == "" || utf8.RuneCountInString(name) > maxNameRunes {
				return nil, bad("raw_name")
			}
			amt := strings.TrimSpace(l.Amount)
			if !amountRe.MatchString(amt) {
				return nil, bad("amount")
			}
			qty := l.Qty
			if math.IsNaN(qty) || math.IsInf(qty, 0) || qty < 0 || qty > maxQty {
				return nil, bad("qty")
			}
			if qty == 0 {
				qty = 1 // bill không in số lượng: một món
			}
			unit := strings.TrimSpace(l.Unit)
			if utf8.RuneCountInString(unit) > maxUnitRunes {
				unit = ""
			}
			c.Lines = append(c.Lines, TextLine{RawName: name, Qty: qty, Unit: unit, Amount: amt})
		}
		out = append(out, c)
	}
	if total == 0 {
		return nil, apperr.New(apperr.CodeNoItems, "No items found. Take a clearer photo.")
	}
	return out, nil
}

// classifyPages gọi Cloud một lần (chỉ chữ) cho mọi dòng rồi dựng Page như Reader trả về.
// Số tiền, số lượng, tên in trên bill luôn lấy từ bản đọc trên máy, Cloud không đổi được.
func (s *Service) classifyPages(ctx context.Context, pages []TextPage, lang string) ([]Page, error) {
	var all []TextLine
	for _, pg := range pages {
		all = append(all, pg.Lines...)
	}
	var classes []LineClass
	var err error
	for attempt := 0; attempt < 2; attempt++ {
		cctx, cancel := context.WithTimeout(ctx, classifyTimeout)
		classes, err = s.classifier.ClassifyLines(cctx, all, lang)
		cancel()
		if err == nil || !errorsIsTransient(err) {
			break
		}
		if dl, ok := ctx.Deadline(); ok && time.Until(dl) < s.retryBudget {
			break // không đủ thời gian cho lần thử lại: trả lỗi để app gửi ảnh lên Cloud
		}
	}
	switch {
	case err == nil && len(classes) != len(all):
		// Cloud trả thiếu dòng: vẫn giữ các dòng, chỉ để trống nhóm (màn sửa đánh dấu cần chọn nhóm).
		s.log.WarnContext(ctx, "classify count mismatch", "want", len(all), "got", len(classes))
		classes = nil
	case err != nil && errorsIsRejected(err):
		return nil, apperr.Wrap(apperr.CodeAIUnavailable, "Mimi can't read receipts right now. Try again later or enter it by hand.", err)
	case err != nil:
		return nil, apperr.Wrap(apperr.CodeReadFailed, "Mimi couldn't read it. Your photos are kept, please try again.", err)
	}
	out := make([]Page, 0, len(pages))
	i := 0
	for _, pg := range pages {
		p := Page{Store: pg.Store, PurchasedOn: pg.PurchasedOn, Currency: pg.Currency,
			TotalPrinted: pg.TotalPrinted, DiscountTotal: pg.DiscountTotal}
		for _, l := range pg.Lines {
			pl := PageLine{RawName: l.RawName, Qty: l.Qty, Unit: l.Unit, Amount: l.Amount}
			if classes != nil {
				c := classes[i]
				pl.Brand, pl.ProductName = c.Brand, c.ProductName
				pl.PackageCount, pl.PackageSize, pl.PackageUnit = nonNeg(c.PackageCount), nonNeg(c.PackageSize), c.PackageUnit
				pl.SourceLang, pl.Translated = c.SourceLang, c.Translated
				pl.CategoryKey, pl.GroupKey, pl.NewGroup = c.CategoryKey, c.GroupKey, c.NewGroup
			}
			p.Lines = append(p.Lines, pl)
			i++
		}
		out = append(out, p)
	}
	return out, nil
}

func nonNeg(v float64) float64 {
	if math.IsNaN(v) || math.IsInf(v, 0) || v < 0 || v > 1e6 {
		return 0
	}
	return v
}

func errorsIsTransient(err error) bool { return errors.Is(err, ErrTransient) }
func errorsIsRejected(err error) bool  { return errors.Is(err, ErrAIRejected) }
