/**
 * Anh chốt 13/11: app thật tạm chỉ chạy tiếng Anh, nước Mỹ, giờ Mỹ, tiền USD. Tiếng Việt và
 * Việt Nam treo lại (code vẫn giữ), người dùng không bật được để app không bị lẫn hai ngôn ngữ.
 * Bản thử nội bộ (mock, e2e) vẫn đổi được để kiểm thử; bản demo trên Claude (VITE_DEMO_US) khóa như app thật.
 */
const env = import.meta.env;
export const US_ONLY = (env.VITE_API_MODE === "live" && !!env.VITE_FIREBASE_API_KEY) || env.VITE_DEMO_US === "1";

/** Múi giờ Mỹ cho chọn trong Cài đặt. */
export const US_TIMEZONES = ["America/New_York", "America/Chicago", "America/Denver", "America/Phoenix", "America/Los_Angeles", "America/Anchorage", "Pacific/Honolulu"];
export const US_DEFAULT_TZ = "America/Los_Angeles";
