/**
 * Món gợi ý ở ô Thêm sản phẩm khi tài khoản ở Mỹ (chốt 13/11): đồ dùng nhà, vệ sinh, giấy, đồ trẻ em,
 * là các nhóm Channel3 tra được giá (backend channel3.Categories), nên có nút mua online và PayPal.
 * Dùng để thử nhanh luồng thanh toán PayPal mà không phải tìm món.
 */
export const C3_SUGGEST = [
  "nuoc-rua-chen", "nuoc-giat", "vien-giat", "giay-ve-sinh", "giay-bep", "khan-uot",
  "tui-rac", "ta-dan", "khan-uot-em-be", "dau-goi", "sua-tam", "kem-danh-rang",
] as const;

/** Nhóm hàng Channel3 tra được giá (khớp backend channel3.Categories). */
export const C3_CATS: readonly string[] = ["me-be", "thuoc", "hoa-pham", "ve-sinh", "giay", "giat-say", "my-pham", "nha-cua", "do-dung-bep", "thu-cung"];

/** Channel3 có thể trả giá cho món này không. */
export const c3Covers = (key: string, category?: string) => C3_CATS.includes(category ?? "") || (C3_SUGGEST as readonly string[]).includes(key);

/** Nhãn tiếng Anh dự phòng (taxonomy 1.4) khi danh sách nhóm chưa tải xong hoặc tải lỗi, để hàng gợi ý không biến mất. */
export const C3_SUGGEST_EN: Record<(typeof C3_SUGGEST)[number], string> = {
  "nuoc-rua-chen": "Dishwashing liquid", "nuoc-giat": "Laundry detergent", "vien-giat": "Laundry pods",
  "giay-ve-sinh": "Toilet paper", "giay-bep": "Kitchen paper towels", "khan-uot": "Wet wipes", "tui-rac": "Trash bags",
  "ta-dan": "Tape diapers", "khan-uot-em-be": "Baby wipes", "dau-goi": "Shampoo", "sua-tam": "Body wash", "kem-danh-rang": "Toothpaste",
};
