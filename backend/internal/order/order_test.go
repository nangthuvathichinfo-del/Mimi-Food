package order

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"strings"
	"testing"
	"time"

	"github.com/smartlife-lab/mimi/backend/internal/apperr"
	"github.com/smartlife-lab/mimi/backend/internal/authz"
	"github.com/smartlife-lab/mimi/backend/internal/braintree"
	"github.com/smartlife-lab/mimi/backend/internal/domain"
	"github.com/smartlife-lab/mimi/backend/internal/market"
	"github.com/smartlife-lab/mimi/backend/internal/paypal"
	"github.com/smartlife-lab/mimi/backend/internal/plan"
	"github.com/smartlife-lab/mimi/backend/internal/receipt"
)

// ---- fakes ----

type memStore struct {
	mandate   Mandate
	orders    map[string]Order
	payments  int
	delivered []Order
	refunds   []Refund
}

func (m *memStore) Mandate(context.Context, string) (Mandate, error) { return m.mandate, nil }
func (m *memStore) SetMandate(_ context.Context, _ string, v Mandate) error {
	m.mandate = v
	return nil
}
func (m *memStore) CreateOrder(_ context.Context, _ string, o Order) error {
	m.orders[o.ID] = o
	return nil
}
func (m *memStore) GetOrder(_ context.Context, _, id string) (Order, error) {
	o, ok := m.orders[id]
	if !ok {
		return Order{}, apperr.ErrNotFound
	}
	return o, nil
}
func (m *memStore) ListOrders(context.Context, string, int) ([]Order, error) {
	var out []Order
	for _, o := range m.orders {
		out = append(out, o)
	}
	return out, nil
}
func (m *memStore) UpdateOrder(_ context.Context, _ string, o Order, from State) error {
	if m.orders[o.ID].State != from {
		return apperr.New(apperr.CodeInvalidState, "changed")
	}
	m.orders[o.ID] = o
	return nil
}
func (m *memStore) RecordPayment(_ context.Context, _ string, o Order, _ *time.Location) error {
	m.payments++
	m.orders[o.ID] = o
	return nil
}
func (m *memStore) ApplyDelivery(_ context.Context, _ string, o Order, _ *time.Location) error {
	m.delivered = append(m.delivered, o)
	m.orders[o.ID] = o
	return nil
}
func (m *memStore) RecordRefund(_ context.Context, _ string, o Order, r Refund, _ *time.Location) error {
	m.refunds = append(m.refunds, r)
	m.orders[o.ID] = o
	return nil
}

func (m *memStore) CardOrder(_ context.Context, txnID string) (string, string, error) {
	for _, o := range m.orders {
		if o.Provider == ProviderBraintree && o.ProviderTxnID == txnID {
			return "u1", o.ID, nil
		}
	}
	return "", "", apperr.ErrNotFound
}

type planLines []plan.Line

func (p planLines) OpenLines(context.Context, string) ([]plan.Line, error) { return p, nil }

// memReceipts: giá hóa đơn đã lưu, theo người dùng.
type memReceipts map[string][]domain.LastPrice

func (m memReceipts) Prices(_ context.Context, uid string, groups []string) ([]domain.LastPrice, error) {
	want := map[string]bool{}
	for _, g := range groups {
		want[g] = true
	}
	var out []domain.LastPrice
	for _, x := range m[uid] {
		if want[x.GroupKey] {
			out = append(out, x)
		}
	}
	return out, nil
}

type fakeVerifier struct{ obs []Observed }

func (f fakeVerifier) VerifyDelivery(context.Context, []receipt.Image, []Expected) ([]Observed, error) {
	return f.obs, nil
}

var owner = authz.Principal{UID: "u1", Role: authz.RoleOwner, Timezone: "Asia/Ho_Chi_Minh"}

func setup(t *testing.T, m Mandate, lines planLines) (*Service, *memStore) {
	t.Helper()
	now := time.Date(2026, 10, 16, 3, 0, 0, 0, time.UTC)
	st := &memStore{mandate: m, orders: map[string]Order{}}
	svc, err := New(st, lines, NewSandboxCatalog(now), paypal.NewFake(), fakeVerifier{}, 25_000,
		slog.New(slog.NewTextHandler(io.Discard, nil)), func() time.Time { return now })
	if err != nil {
		t.Fatal(err)
	}
	return svc, st
}

func code(err error) apperr.Code {
	var ae *apperr.Error
	if errors.As(err, &ae) {
		return ae.Code
	}
	return ""
}

var enabled = Mandate{Enabled: true, Categories: []string{CategoryGrocery, CategoryHousehold}, PriceTolerancePct: 10, MaxOrderVND: 1_000_000}

// ---- tests ----

func TestToUSD(t *testing.T) {
	for _, c := range []struct {
		vnd  int64
		want string
	}{{100_000, "4.00"}, {12_345, "0.49"}, {12_500, "0.50"}, {0, "0.00"}} {
		if got := ToUSD(c.vnd, 25_000); got != c.want {
			t.Errorf("ToUSD(%d) = %s want %s", c.vnd, got, c.want)
		}
	}
}

func TestBasketAndMandate(t *testing.T) {
	ctx := context.Background()
	lines := planLines{
		{Key: "trung", Name: "Trứng", Qty: 12, Unit: "qua", NeedBy: "2026-10-18"},
		{Key: "sua-tuoi", Name: "Sữa tươi", Qty: 2, Unit: "hop"},
		{Key: "khong-ban", Name: "Món lạ", Qty: 1},
	}

	t.Run("resolves packs, prices, ETA, missing products", func(t *testing.T) {
		svc, _ := setup(t, enabled, lines)
		b, err := svc.Basket(ctx, owner, nil, nil)
		if err != nil {
			t.Fatal(err)
		}
		if len(b.Lines) != 2 || len(b.Missing) != 1 || b.Missing[0] != "khong-ban" {
			t.Fatalf("basket %+v", b)
		}
		var trung Line
		for _, l := range b.Lines {
			if l.Key == "trung" {
				trung = l
			}
		}
		// 12 quả, vỉ 10 quả: 2 vỉ.
		if trung.Qty != 2 || trung.TotalVND != 68_000 || trung.ETA != "2026-10-17" {
			t.Fatalf("trung %+v", trung)
		}
		if b.TotalVND != 68_000+64_000 || b.AmountUSD != "5.28" || b.Decision.Result != Allow {
			t.Fatalf("total %d usd %s decision %+v", b.TotalVND, b.AmountUSD, b.Decision)
		}
	})

	t.Run("price above tolerance asks", func(t *testing.T) {
		svc, _ := setup(t, enabled, planLines{{Key: "dau-an", Name: "Dầu ăn", Qty: 1, Unit: "l"}})
		b, _ := svc.Basket(ctx, owner, nil, nil)
		if b.Decision.Result != Ask || b.Decision.Reasons[0].Code != "price_guard" {
			t.Fatalf("decision %+v", b.Decision)
		}
	})

	t.Run("item outside plan is blocked", func(t *testing.T) {
		svc, _ := setup(t, enabled, lines)
		b, _ := svc.Basket(ctx, owner, []string{"trung", "gao"}, nil)
		if b.Decision.Result != Block {
			t.Fatalf("decision %+v", b.Decision)
		}
	})

	t.Run("no category, on/off or budget rules: plan plus Mimi's prices is enough", func(t *testing.T) {
		m := enabled
		m.Enabled = false
		m.Categories = []string{CategoryGrocery}
		m.MaxOrderVND = 50_000
		svc, _ := setup(t, m, planLines{{Key: "nuoc-giat", Name: "Nước giặt", Qty: 1}})
		b, _ := svc.Basket(ctx, owner, nil, nil)
		if b.Decision.Result != Allow || len(b.Decision.Reasons) != 0 {
			t.Fatalf("decision %+v", b.Decision)
		}
	})

	t.Run("delivery guard asks", func(t *testing.T) {
		svc, _ := setup(t, enabled, planLines{{Key: "gao", Name: "Gạo", Qty: 5, Unit: "kg", NeedBy: "2026-10-17"}})
		b, _ := svc.Basket(ctx, owner, nil, nil)
		if b.Decision.Result != Ask || b.Decision.Reasons[0].Code != "delivery_guard" {
			t.Fatalf("decision %+v", b.Decision)
		}
	})

	t.Run("max authorized price", func(t *testing.T) {
		if MaxAuthorizedPrice(100_000, 15) != 115_000 {
			t.Fatal("formula")
		}
	})
}

func TestOnlineFlow(t *testing.T) {
	ctx := context.Background()
	lines := planLines{
		{Key: "trung", Name: "Trứng", Qty: 20, Unit: "qua", CategoryKey: "tuoi-song"},
		{Key: "sua-tuoi", Name: "Sữa tươi", Qty: 2, Unit: "hop", CategoryKey: "sua"},
	}
	svc, st := setup(t, enabled, lines)

	o, err := svc.Checkout(ctx, owner, CheckoutRequest{Approve: true})
	if err != nil {
		t.Fatal(err)
	}
	if o.State != StateAwaitingPayment || o.PayPalOrderID == "" || o.TotalVND != 132_000 {
		t.Fatalf("checkout %+v", o)
	}
	if _, err := svc.Advance(ctx, owner, o.ID); code(err) != apperr.CodeInvalidState {
		t.Fatalf("advance before payment: %v", err)
	}

	o, err = svc.Capture(ctx, owner, o.ID)
	if err != nil || o.State != StatePaid || o.CaptureID == "" || st.payments != 1 {
		t.Fatalf("capture %v %+v", err, o)
	}
	again, err := svc.Capture(ctx, owner, o.ID)
	if err != nil || again.CaptureID != o.CaptureID || st.payments != 1 {
		t.Fatalf("capture must be idempotent: %v payments=%d", err, st.payments)
	}

	// Payment không phải hàng đã nhận: Verify bị từ chối trước DELIVERED.
	if _, err := svc.Verify(ctx, owner, o.ID, VerifyRequest{}); code(err) != apperr.CodeInvalidState {
		t.Fatalf("verify before delivered: %v", err)
	}
	for _, want := range []State{StateOrdered, StateShipped, StateDelivered} {
		if o, err = svc.Advance(ctx, owner, o.ID); err != nil || o.State != want {
			t.Fatalf("advance to %s: %v %s", want, err, o.State)
		}
	}

	// Trứng: đặt 2 vỉ, nhận 1 vỉ. Sữa đủ.
	o, err = svc.Verify(ctx, owner, o.ID, VerifyRequest{Actual: map[string]float64{"trung": 1, "sua-tuoi": 2}})
	if err != nil {
		t.Fatal(err)
	}
	if o.State != StateVerified || o.SuggestedRefundVND != 34_000 || len(st.delivered) != 1 {
		t.Fatalf("verify %+v", o)
	}
	for _, l := range o.Lines {
		if (l.Key == "trung" && l.Match != "partial") || (l.Key == "sua-tuoi" && l.Match != "match") {
			t.Fatalf("match %+v", l)
		}
	}

	if _, err := svc.Refund(ctx, owner, o.ID, RefundRequest{Reason: "bogus"}); code(err) != apperr.CodeValidation {
		t.Fatalf("bad reason: %v", err)
	}
	o, err = svc.Refund(ctx, owner, o.ID, RefundRequest{Reason: "missing"})
	if err != nil {
		t.Fatal(err)
	}
	if o.RefundedVND != 34_000 || o.NetVND != 98_000 || len(o.Refunds) != 1 || o.Refunds[0].AmountUSD != "1.36" || o.SuggestedRefundVND != 0 {
		t.Fatalf("refund %+v", o)
	}
	if _, err := svc.Refund(ctx, owner, o.ID, RefundRequest{Reason: "other", AmountVND: 200_000}); code(err) != apperr.CodeValidation {
		t.Fatalf("over-refund: %v", err)
	}
}

func TestCheckoutGuards(t *testing.T) {
	ctx := context.Background()
	svc, _ := setup(t, enabled, planLines{{Key: "dau-an", Name: "Dầu ăn", Qty: 1, Unit: "l"}})
	if _, err := svc.Checkout(ctx, owner, CheckoutRequest{}); code(err) != apperr.CodeApprovalRequired {
		t.Fatalf("ask without approve: %v", err)
	}
	o, err := svc.Checkout(ctx, owner, CheckoutRequest{Approve: true})
	if err != nil || !o.ApprovedByUser {
		t.Fatalf("approved ask: %v %+v", err, o)
	}
	svc2, _ := setup(t, enabled, planLines{{Key: "trung", Name: "Trứng", Qty: 10, Unit: "qua"}})
	if _, err := svc2.Checkout(ctx, owner, CheckoutRequest{Keys: []string{"gao"}}); code(err) != apperr.CodeMandateBlocked {
		t.Fatalf("blocked: %v", err)
	}
	member := authz.Principal{UID: "m", Role: authz.RoleMember}
	// Chốt 13/11: thành viên tự mua online bằng tài khoản của mình.
	if _, err := svc2.Checkout(ctx, member, CheckoutRequest{Approve: true}); err != nil {
		t.Fatalf("member checkout: %v", err)
	}
	if _, err := svc2.Checkout(ctx, authz.Principal{UID: "x"}, CheckoutRequest{}); code(err) != apperr.CodeForbidden {
		t.Fatalf("no role: %v", err)
	}
	if _, err := svc2.Get(ctx, owner, "../x"); !errors.Is(err, apperr.ErrNotFound) {
		t.Fatalf("bad id: %v", err)
	}
}

// Vấn đề 44: đơn phải ghi lại tỷ giá đã dùng, lấy từ đâu và của ngày nào.
func TestCheckoutRecordsRateInfo(t *testing.T) {
	lines := planLines{{Key: "trung", Name: "Trứng", Qty: 20, Unit: "qua", CategoryKey: "tuoi-song"}}
	svc, _ := setup(t, enabled, lines)
	svc.WithRateInfo("vietcombank-ban-ra", "2026-11-01")
	o, err := svc.Checkout(context.Background(), owner, CheckoutRequest{Approve: true})
	if err != nil {
		t.Fatal(err)
	}
	if o.VNDPerUSD != 25_000 || o.RateSource != "vietcombank-ban-ra" || o.RateAsOf != "2026-11-01" {
		t.Fatalf("rate info %d %q %q", o.VNDPerUSD, o.RateSource, o.RateAsOf)
	}
}

// Lỗi N4: món trong Kế hoạch dùng mã của 300 nhóm (dau-goi-nam, trung-ga) phải tìm được hàng.
func TestCatalogMatchesTaxonomyKeys(t *testing.T) {
	c := NewSandboxCatalog(time.Now())
	for k, want := range map[string]string{"dau-goi-nam": "dau-goi", "trung-ga": "trung", "kem-duong-the": "kem-duong", "sua-hat": "sua-hat"} {
		if p, ok := c.Product(k); !ok || p.Key != want {
			t.Errorf("Product(%q) = %q %v want %q", k, p.Key, ok, want)
		}
	}
	if _, ok := c.Product("bao-cao-su"); ok {
		t.Error("bao-cao-su must not match")
	}
}

// Trả bằng thẻ (Braintree): checkout không tạo PayPal order, PayCard thu tiền bằng nonce,
// refund đi qua Braintree.
func TestCardFlow(t *testing.T) {
	ctx := context.Background()
	lines := planLines{{Key: "sua-tuoi", Name: "Sữa tươi", Qty: 2, Unit: "hop", CategoryKey: "sua"}}
	svc, st := setup(t, enabled, lines)

	if b, _ := svc.Basket(ctx, owner, nil, nil); b.CardEnabled {
		t.Fatal("card must be off without Braintree")
	}
	if _, err := svc.Checkout(ctx, owner, CheckoutRequest{Provider: ProviderBraintree}); code(err) != apperr.CodePaymentNotEnabled {
		t.Fatalf("card disabled: %v", err)
	}
	if _, err := svc.Checkout(ctx, owner, CheckoutRequest{Provider: "visa"}); code(err) != apperr.CodeValidation {
		t.Fatalf("bad provider: %v", err)
	}
	svc.WithCards(braintree.NewFake())
	if b, _ := svc.Basket(ctx, owner, nil, nil); !b.CardEnabled {
		t.Fatal("card_enabled")
	}
	if tok, err := svc.CardToken(ctx, owner); err != nil || tok != braintree.FakeClientToken {
		t.Fatalf("token %v %q", err, tok)
	}

	o, err := svc.Checkout(ctx, owner, CheckoutRequest{Provider: ProviderBraintree, Approve: true})
	if err != nil || o.Provider != ProviderBraintree || o.PayPalOrderID != "" || o.State != StateAwaitingPayment {
		t.Fatalf("checkout %v %+v", err, o)
	}
	if _, err := svc.Capture(ctx, owner, o.ID); code(err) != apperr.CodeInvalidState {
		t.Fatalf("paypal capture on card order: %v", err)
	}
	if _, err := svc.PayCard(ctx, owner, o.ID, ""); code(err) != apperr.CodeValidation {
		t.Fatalf("empty nonce: %v", err)
	}
	if _, err := svc.PayCard(ctx, owner, o.ID, "declined-nonce"); code(err) != apperr.CodePaymentFailed {
		t.Fatalf("declined: %v", err)
	}
	o, err = svc.PayCard(ctx, owner, o.ID, braintree.FakeNonce)
	if err != nil || o.State != StatePaid || o.ProviderTxnID == "" || st.payments != 1 {
		t.Fatalf("pay %v %+v", err, o)
	}
	again, err := svc.PayCard(ctx, owner, o.ID, braintree.FakeNonce)
	if err != nil || again.ProviderTxnID != o.ProviderTxnID || st.payments != 1 {
		t.Fatalf("pay must be idempotent: %v payments=%d", err, st.payments)
	}

	for range 3 {
		if o, err = svc.Advance(ctx, owner, o.ID); err != nil {
			t.Fatal(err)
		}
	}
	if o, err = svc.Verify(ctx, owner, o.ID, VerifyRequest{Actual: map[string]float64{"sua-tuoi": 1}}); err != nil {
		t.Fatal(err)
	}
	o, err = svc.Refund(ctx, owner, o.ID, RefundRequest{Reason: "missing"})
	if err != nil || len(o.Refunds) != 1 || !strings.HasPrefix(o.Refunds[0].ID, "FAKEBTREF-") {
		t.Fatalf("refund %v %+v", err, o)
	}

	// PayCard không áp cho đơn PayPal.
	pp, _ := svc.Checkout(ctx, owner, CheckoutRequest{Approve: true})
	if _, err := svc.PayCard(ctx, owner, pp.ID, braintree.FakeNonce); code(err) != apperr.CodeInvalidState {
		t.Fatalf("card on paypal order: %v", err)
	}
}

func btWebhook(kind, ts, subject string) (string, string) {
	return braintree.SignWebhook(braintree.FakePublicKey, braintree.FakePrivateKey,
		"<notification><kind>"+kind+"</kind><timestamp type=\"datetime\">"+ts+"</timestamp><subject>"+subject+"</subject></notification>")
}

func TestCardWebhook(t *testing.T) {
	ctx := context.Background()
	lines := planLines{{Key: "sua-tuoi", Name: "Sữa tươi", Qty: 2, Unit: "hop", CategoryKey: "sua"}}
	svc, st := setup(t, enabled, lines)
	if err := svc.CardWebhook(ctx, "x", "y"); code(err) != apperr.CodePaymentNotEnabled {
		t.Fatalf("disabled: %v", err)
	}
	svc.WithCards(braintree.NewFake())
	o, err := svc.Checkout(ctx, owner, CheckoutRequest{Provider: ProviderBraintree, Approve: true})
	if err != nil {
		t.Fatal(err)
	}
	if o, err = svc.PayCard(ctx, owner, o.ID, braintree.FakeNonce); err != nil {
		t.Fatal(err)
	}
	txn := "<transaction><id>" + o.ProviderTxnID + "</id><order-id>" + o.ID + "</order-id></transaction>"

	sig, payload := btWebhook(braintree.KindTransactionSettled, "2026-10-17T03:00:00Z", txn)
	if err := svc.CardWebhook(ctx, sig+"0", payload); code(err) != apperr.CodeBadRequest {
		t.Fatalf("bad signature must be rejected: %v", err)
	}
	if err := svc.CardWebhook(ctx, "other-key|"+sig[len(braintree.FakePublicKey)+1:], payload); code(err) != apperr.CodeBadRequest {
		t.Fatalf("other public key must be rejected: %v", err)
	}
	if err := svc.CardWebhook(ctx, sig, payload); err != nil {
		t.Fatal(err)
	}
	if got := st.orders[o.ID]; got.CardStatus != "settled" || got.State != StatePaid {
		t.Fatalf("settled: %+v", got)
	}

	// Khiếu nại: transaction nằm trong dispute.
	sig, payload = btWebhook(braintree.KindDisputeOpened, "2026-10-20T03:00:00Z", "<dispute><id>D1</id>"+txn+"</dispute>")
	if err := svc.CardWebhook(ctx, sig, payload); err != nil {
		t.Fatal(err)
	}
	if got := st.orders[o.ID].CardStatus; got != "disputed" {
		t.Fatalf("disputed: %q", got)
	}
	// Tin cũ đến muộn không ghi đè.
	sig, payload = btWebhook(braintree.KindTransactionSettled, "2026-10-18T03:00:00Z", txn)
	if err := svc.CardWebhook(ctx, sig, payload); err != nil || st.orders[o.ID].CardStatus != "disputed" {
		t.Fatalf("stale: %v %q", err, st.orders[o.ID].CardStatus)
	}
	// Kind không theo dõi, check, giao dịch lạ: bỏ qua, không lỗi.
	for _, c := range [][2]string{
		{braintree.KindCheck, ""},
		{"subscription_charged_successfully", txn},
		{braintree.KindTransactionSettled, "<transaction><id>unknown</id></transaction>"},
	} {
		sig, payload = btWebhook(c[0], "2026-10-21T03:00:00Z", c[1])
		if err := svc.CardWebhook(ctx, sig, payload); err != nil {
			t.Fatalf("%s: %v", c[0], err)
		}
	}
	if got := st.orders[o.ID].CardStatus; got != "disputed" {
		t.Fatalf("ignored kinds changed status: %q", got)
	}
}

type memMarket map[string]market.Entry

func (m memMarket) Entries(_ context.Context, keys []string) (map[string]market.Entry, error) {
	out := map[string]market.Entry{}
	for _, k := range keys {
		if e, ok := m[k]; ok {
			out[k] = e
		}
	}
	return out, nil
}

// Anh báo 13/11: chọn giá Channel3 ở So sánh giá thì Buy online phải có món đó để trả PayPal.
// Chốt 14/11: shop ảo Mimi Demo Shop bán mọi món có giá khảo được, ưu tiên giá người dùng chọn.
func TestDemoShopBasket(t *testing.T) {
	ctx := context.Background()
	us := owner
	us.Country = "US"
	lines := planLines{
		{Key: "pampers-sensitive-wipes", Name: "Pampers Sensitive wipes", Qty: 2},
		{Key: "milk", Name: "Whole milk", Qty: 1},
		{Key: "bread", Name: "Bread", Qty: 1},
		{Key: "khong-ban", Name: "Món lạ", Qty: 1},
	}
	svc, _ := setup(t, enabled, lines)
	svc.WithMarket(memMarket{
		market.ItemID("US", "Pampers Sensitive wipes"): {Prices: []market.Price{
			{Store: "Target", PriceVND: 80_000, Local: 3.2, Currency: "USD", Source: "gemini_search"},
			{Store: "CVS", PriceVND: 76_000, Local: 2.99, Currency: "USD", Source: "channel3", URL: "https://buy.example/cvs", On: "2026-10-15"},
			{Store: "Walgreens", PriceVND: 90_000, Local: 3.5, Currency: "USD", Source: "channel3"},
		}},
		market.ItemID("US", "Whole milk"): {Prices: []market.Price{
			{Store: "Kroger", PriceVND: 100_000, Local: 4, Currency: "USD", Source: "gemini_search"},
		}},
	})
	svc.WithReceiptPrices(memReceipts{us.UID: {
		{GroupKey: "bread", Store: "Walmart", Unit: 45_000},
		{GroupKey: "bread", Store: "CVS", Unit: 50_000},
	}})
	b, err := svc.Basket(ctx, us, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	if b.Merchant != DemoMerchant || len(b.Lines) != 2 || len(b.Missing) != 2 {
		t.Fatalf("%+v", b)
	}
	// Không chọn gì: Channel3 rẻ nhất, rồi giá rẻ nhất mọi nguồn (Gemini cho sữa).
	if w := b.Lines[1]; w.Key != "pampers-sensitive-wipes" || w.UnitPriceVND != 74_750 || w.Qty != 2 || w.RefStore != "CVS" || w.RefSource != "channel3" || w.RefURL == "" || w.PriceOn != "2026-10-15" || w.ProductName != "Pampers Sensitive wipes" {
		t.Fatalf("wipes %+v", w)
	}
	if m := b.Lines[0]; m.Key != "milk" || m.UnitPriceVND != 100_000 || m.RefStore != "Kroger" || m.RefSource != "gemini_search" {
		t.Fatalf("milk %+v", m)
	}
	if b.AmountUSD != "9.98" || b.Decision.Result != Allow {
		t.Fatalf("amount %s %+v", b.AmountUSD, b.Decision)
	}
	// Người dùng chọn Target (Gemini) cho khăn ướt và giá hóa đơn cũ cho bánh mì.
	picks := map[string]Pick{
		"pampers-sensitive-wipes": {Source: "gemini_search", Store: "Target", PriceVND: 80_000},
		"bread":                   {Source: "receipt", Store: "CVS", PriceVND: 50_000},
	}
	b, _ = svc.Basket(ctx, us, nil, picks)
	if len(b.Lines) != 3 {
		t.Fatalf("%+v", b.Lines)
	}
	got := map[string]Line{}
	for _, l := range b.Lines {
		got[l.Key] = l
	}
	if w := got["pampers-sensitive-wipes"]; w.UnitPriceVND != 80_000 || w.SnapshotPriceVND != 80_000 || w.RefStore != "Target" {
		t.Fatalf("picked wipes %+v", w)
	}
	if br := got["bread"]; br.UnitPriceVND != 50_000 || br.RefSource != "receipt" {
		t.Fatalf("bread %+v", br)
	}
	// Giá đã tăng hơn 10% so với lúc người dùng xem: hỏi lại (ASK), không chặn.
	picks["pampers-sensitive-wipes"] = Pick{Source: "gemini_search", Store: "Target", PriceVND: 70_000}
	b, _ = svc.Basket(ctx, us, nil, picks)
	if b.Decision.Result != Ask || b.Decision.Reasons[0].Code != "price_guard" {
		t.Fatalf("%+v", b.Decision)
	}
	// Checklist bảo mật mục 12 / test 3: sửa price_vnd của giá hóa đơn trong request không làm đổi
	// số tiền thu; server lấy giá trên hóa đơn đã lưu, số client gửi chỉ là mốc để hỏi lại.
	b, _ = svc.Basket(ctx, us, []string{"bread"}, map[string]Pick{"bread": {Source: "receipt", Store: "CVS", PriceVND: 1_000}})
	if len(b.Lines) != 1 || b.Lines[0].UnitPriceVND != 50_000 || b.Lines[0].RefStore != "CVS" || b.Decision.Result != Ask {
		t.Fatalf("tampered receipt price: %+v %+v", b.Lines, b.Decision)
	}
	// Cửa hàng không có trên hóa đơn nào: lấy cửa hàng rẻ nhất trên hóa đơn.
	b, _ = svc.Basket(ctx, us, []string{"bread"}, map[string]Pick{"bread": {Source: "receipt", Store: "Nowhere", PriceVND: 45_000}})
	if len(b.Lines) != 1 || b.Lines[0].UnitPriceVND != 45_000 || b.Lines[0].RefStore != "Walmart" {
		t.Fatalf("unknown store: %+v", b.Lines)
	}
	// Người khác không dùng được hóa đơn của chủ nhà; món không có hóa đơn thì bỏ lựa chọn.
	stranger := us
	stranger.UID = "stranger"
	b, _ = svc.Basket(ctx, stranger, []string{"bread"}, map[string]Pick{"bread": {Source: "receipt", Store: "CVS", PriceVND: 1_000}})
	if len(b.Lines) != 0 || len(b.Missing) != 1 {
		t.Fatalf("receipt pick without receipt: %+v", b)
	}
	// Giá hóa đơn cũ vô lý (quá trần) thì bỏ qua lựa chọn đó.
	b, _ = svc.Basket(ctx, us, []string{"bread"}, map[string]Pick{"bread": {Source: "receipt", PriceVND: maxPickVND + 1}})
	if len(b.Lines) != 0 || len(b.Missing) != 1 {
		t.Fatalf("%+v", b)
	}
	// Ở Mỹ không dùng hàng mẫu Sandbox: "trung" có trong catalog mẫu nhưng không có giá khảo được.
	svc2, _ := setup(t, enabled, planLines{{Key: "trung", Name: "Eggs", Qty: 10, Unit: "qua"}})
	svc2.WithMarket(memMarket{})
	if b, _ := svc2.Basket(ctx, us, nil, nil); len(b.Lines) != 0 || b.Merchant != DemoMerchant {
		t.Fatalf("%+v", b)
	}
	// Việt Nam vẫn dùng catalog mẫu.
	if b, _ := svc2.Basket(ctx, owner, nil, nil); len(b.Lines) != 1 {
		t.Fatalf("%+v", b)
	}
}

// Đơn của shop ảo tự chạy Paid → Ordered → Shipped → Delivered, mỗi bước DemoStep.
func TestDemoShopAutoAdvance(t *testing.T) {
	ctx := context.Background()
	us := owner
	us.Country = "US"
	svc, st := setup(t, enabled, planLines{{Key: "milk", Name: "Whole milk", Qty: 1}})
	svc.WithMarket(memMarket{market.ItemID("US", "Whole milk"): {Prices: []market.Price{{Store: "Kroger", PriceVND: 100_000, Source: "gemini_search"}}}})
	o, err := svc.Checkout(ctx, us, CheckoutRequest{})
	if err != nil {
		t.Fatal(err)
	}
	if o, err = svc.Capture(ctx, us, o.ID); err != nil || o.State != StatePaid {
		t.Fatalf("%v %s", err, o.State)
	}
	start := svc.now()
	at := func(d time.Duration) { svc.now = func() time.Time { return start.Add(d) } }
	at(DemoStep - time.Second)
	if o, _ = svc.Get(ctx, us, o.ID); o.State != StatePaid {
		t.Fatalf("too early: %s", o.State)
	}
	at(2*DemoStep + time.Second)
	if o, _ = svc.Get(ctx, us, o.ID); o.State != StateShipped || st.orders[o.ID].State != StateShipped {
		t.Fatalf("want shipped: %s", o.State)
	}
	at(time.Hour)
	list, _ := svc.List(ctx, us)
	if len(list) != 1 || list[0].State != StateDelivered || len(list[0].Events) != 5 {
		t.Fatalf("%+v", list)
	}
	// Đã giao thì dừng, chờ người dùng kiểm hàng.
	if o, _ = svc.Get(ctx, us, o.ID); o.State != StateDelivered {
		t.Fatalf("%s", o.State)
	}
}

// Taxonomy 1.4: bia rượu chỉ theo dõi (BLOCK); thuốc, đồ y tế, thực phẩm bổ sung hỏi lại (ASK).
func TestEvaluatePermission(t *testing.T) {
	line := func(key, perm string) Line {
		return Line{Key: key, InPlan: true, UnitPriceVND: 100, SnapshotPriceVND: 100, Permission: perm}
	}
	m := DefaultMandate()
	if d := Evaluate(m, Basket{Lines: []Line{line("gao", "")}}); d.Result != Allow {
		t.Fatalf("standard: %+v", d)
	}
	if d := Evaluate(m, Basket{Lines: []Line{line("gao", ""), line("magnesium-supplements", "wellness_review")}}); d.Result != Ask || d.Reasons[0].Code != "manual_review" {
		t.Fatalf("review: %+v", d)
	}
	if d := Evaluate(m, Basket{Lines: []Line{line("beer", "age_restricted"), line("magnesium-supplements", "wellness_review")}}); d.Result != Block || d.Reasons[0].Code != "age_restricted" {
		t.Fatalf("age: %+v", d)
	}
}
