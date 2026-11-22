/** Chuỗi cho Mimi AI Scan / Scan Food (#BuildHybridAI). Bản thi chạy en-US; giữ bản tiếng Việt cho người dùng Mimi. */
import { uiLang } from "./index";

const en = {
  chooser: {
    title: "Mimi AI Scan",
    receipt: "Scan Receipt", receiptSub: "Track spending & inventory",
    food: "Scan Food", foodSub: "Identify ingredients & nutrition",
    history: "Food History",
  },
  home: { scan: "SCAN" },
  pick: {
    title: "Food Scan", heading: "Scan your meal", sub: "Take a photo to identify ingredients and estimate nutrition",
    take: "Take Photo", gallery: "Choose from Gallery", tip: "Use a clear, well-lit photo of one plate.",
    analyze: "Analyze meal", change: "Choose another photo",
    privacy: "On Chrome with Gemini Nano the photo is analyzed on this device. Otherwise it is sent to Google Gemini through Firebase to be analyzed.",
    badType: "This file is not a photo Mimi can read. Use a JPEG, PNG or WebP image.",
    tooBig: "This photo is too large (over 15 MB). Choose a smaller one.",
    readFail: "Mimi couldn't open this photo. Try another one.",
  },
  stages: {
    preparing: "Preparing photo", analyzing: "Analyzing image", normalizing: "Matching ingredient names",
    matching: "Looking up USDA FoodData Central", done: "Ready",
  },
  analyzing: { title: "Analyzing", cancel: "Cancel", retry: "Retry", failed: "Mimi couldn't analyze this photo." },
  review: {
    title: "Review Ingredients", dish: "Meal name", grams: "g", usda: "USDA match", noMatch: "No USDA match. Search again or this ingredient won't be counted.",
    pleaseConfirm: "Please confirm", include: "Include", remove: "Remove", add: "Add ingredient", addPh: "e.g. avocado",
    search: "Search USDA", calc: "Calculate nutrition", prep: { raw: "raw", cooked: "cooked", unknown: "—" },
    aiHint: "Suggested by AI. Check each ingredient and weight before calculating.", confidence: (p: number) => `${p}% sure`,
    noneIncluded: "Include at least one ingredient.",
    confirmDish: "Mimi isn't sure about this meal. Please check the name.", alternatives: "Could also be:",
  },
  result: {
    title: "Food Scan Result", estimated: "Estimated Nutrition", per: "per serving", servings: "Servings", kcal: "Calories", protein: "Protein", carbs: "Carbs", fat: "Fat",
    ingredients: "Ingredients", edit: "Edit ingredients", save: "Save Meal", saved: "Saved to Food History",
    incomplete: "Some USDA values are missing, so these totals are lower bounds.",
    how: "How Mimi analyzed this meal", usdaLookup: "USDA lookup", nutrientsFrom: "Nutrition values", at: "Analyzed",
    unmatched: "not counted (no USDA match)",
  },
  exec: { local: "On-device", cloud: "Cloud", mock: "Demo data", unknown: "Not run" } as Record<string, string>,
  task: { "image-analysis": "Image analysis", "ingredient-normalization": "Ingredient normalization", "meal-suggestion": "Meal suggestion" } as Record<string, string>,
  history: { title: "Food History", empty: "No saved meals yet.", del: "Delete", scan: "Scan a meal", localNote: "Saved on this device." },
};

const vi: typeof en = {
  chooser: {
    title: "Mimi AI Scan",
    receipt: "Quét hóa đơn", receiptSub: "Theo dõi chi tiêu và đồ trong nhà",
    food: "Quét món ăn", foodSub: "Nhận diện nguyên liệu và dinh dưỡng",
    history: "Lịch sử món ăn",
  },
  home: { scan: "QUÉT" },
  pick: {
    title: "Quét món ăn", heading: "Quét bữa ăn", sub: "Chụp ảnh để nhận diện nguyên liệu và ước tính dinh dưỡng",
    take: "Chụp ảnh", gallery: "Chọn từ thư viện", tip: "Chụp rõ, đủ sáng, một đĩa mỗi ảnh.",
    analyze: "Phân tích món", change: "Chọn ảnh khác",
    privacy: "Trên Chrome có Gemini Nano, ảnh được phân tích ngay trên máy. Nếu không, ảnh được gửi tới Google Gemini qua Firebase để phân tích.",
    badType: "Tệp này không phải ảnh Mimi đọc được. Dùng ảnh JPEG, PNG hoặc WebP.",
    tooBig: "Ảnh quá lớn (trên 15 MB). Chọn ảnh nhỏ hơn.",
    readFail: "Mimi không mở được ảnh này. Thử ảnh khác.",
  },
  stages: {
    preparing: "Chuẩn bị ảnh", analyzing: "Phân tích ảnh", normalizing: "Chuẩn hóa tên nguyên liệu",
    matching: "Tra USDA FoodData Central", done: "Xong",
  },
  analyzing: { title: "Đang phân tích", cancel: "Hủy", retry: "Thử lại", failed: "Mimi chưa phân tích được ảnh này." },
  review: {
    title: "Xem lại nguyên liệu", dish: "Tên món", grams: "g", usda: "Bản ghi USDA", noMatch: "Chưa ghép được USDA. Tìm lại, nếu không nguyên liệu này sẽ không được tính.",
    pleaseConfirm: "Xác nhận giúp", include: "Tính vào", remove: "Xóa", add: "Thêm nguyên liệu", addPh: "ví dụ avocado",
    search: "Tìm USDA", calc: "Tính dinh dưỡng", prep: { raw: "sống", cooked: "chín", unknown: "—" },
    aiHint: "AI gợi ý. Kiểm tra từng nguyên liệu và khối lượng trước khi tính.", confidence: (p: number) => `chắc ${p}%`,
    noneIncluded: "Chọn ít nhất một nguyên liệu.",
    confirmDish: "Mimi chưa chắc về món này. Bạn kiểm tra lại tên món giúp.", alternatives: "Cũng có thể là:",
  },
  result: {
    title: "Kết quả", estimated: "Dinh dưỡng ước tính", per: "mỗi khẩu phần", servings: "Số khẩu phần", kcal: "Năng lượng", protein: "Đạm", carbs: "Tinh bột", fat: "Chất béo",
    ingredients: "Nguyên liệu", edit: "Sửa nguyên liệu", save: "Lưu bữa ăn", saved: "Đã lưu vào Lịch sử món ăn",
    incomplete: "USDA thiếu một vài số liệu, nên tổng này là mức tối thiểu.",
    how: "Mimi đã phân tích bữa này thế nào", usdaLookup: "Tra USDA", nutrientsFrom: "Số liệu dinh dưỡng", at: "Thời điểm",
    unmatched: "không tính (chưa ghép USDA)",
  },
  exec: { local: "Trên máy", cloud: "Cloud", mock: "Dữ liệu mẫu", unknown: "Chưa chạy" },
  task: { "image-analysis": "Phân tích ảnh", "ingredient-normalization": "Chuẩn hóa nguyên liệu", "meal-suggestion": "Gợi ý món" },
  history: { title: "Lịch sử món ăn", empty: "Chưa lưu bữa nào.", del: "Xóa", scan: "Quét một bữa", localNote: "Lưu trên máy này." },
};

export const ft = uiLang === "vi" ? vi : en;
