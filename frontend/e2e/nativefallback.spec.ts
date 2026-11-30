import { expect, test } from "@playwright/test";

// APK trên máy chưa đăng ký App Check debug token: mọi lời gọi native báo lỗi App Check.
// Scan Food vẫn phải ra kết quả nhờ Cloud dự phòng qua web (bản thử: engine mẫu), và S05 ghi lại lần native lỗi.
test("App Android: native AI lỗi App Check thì Scan Food vẫn ra kết quả qua Cloud web", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__nativeCalls = [] as string[];
    w.mimiNativeAI = {
      run: (task: string) => {
        (w.__nativeCalls as string[]).push(task);
        return Promise.reject(new Error("Firebase App Check token is invalid."));
      },
      info: () => ({ platform: "android", mode: "PREFER_ON_DEVICE", device: "test", app: "0.7" }),
      nanoStatus: () => Promise.resolve("UNAVAILABLE"),
    };
  });
  await page.goto("/?ui=vi");
  await page.locator("input[type=email]").fill("lan@gmail.com");
  await page.locator("input").nth(1).fill("Lan");
  await page.getByRole("button", { name: "Nhận link đăng nhập" }).click();
  await page.getByText("Mở link (bản thử)").click();
  await expect(page.getByText("Chào Lan!")).toBeVisible();

  await page.getByText("QUÉT", { exact: true }).click();
  await page.getByRole("link", { name: /^Quét món ăn/ }).click();
  const shot = await page.screenshot({ type: "jpeg" });
  await page.locator("input[type=file]").nth(1).setInputFiles({ name: "meal.jpg", mimeType: "image/jpeg", buffer: shot });
  await page.getByRole("button", { name: "Phân tích món" }).click();

  await expect(page.getByRole("heading", { name: "Xem lại nguyên liệu" })).toBeVisible();
  await expect(page.getByText("Mimi nhận ra:")).toBeVisible();
  // S04: một dòng báo đây là chuyện bình thường của APK cài ngoài Google Play, không phải lỗi.
  await expect(page.getByText(/^Lưu ý, không phải lỗi/)).toBeVisible();
  const calls = await page.evaluate(() => (window as unknown as { __nativeCalls: string[] }).__nativeCalls);
  expect(calls).toContain("image-analysis");
  expect(calls).toContain("ingredient-normalization");
  await page.getByRole("button", { name: "Tính dinh dưỡng" }).click();
  await expect(page.getByRole("heading", { name: "American Breakfast" })).toBeVisible();
  await expect(page.getByText("Mimi đã phân tích bữa này thế nào")).toBeVisible();
  // Dòng giải thích ngắn thay cho lỗi kỹ thuật.
  await expect(page.getByText(/installed outside Google Play/).first()).toBeAttached();
  expect(errors).toEqual([]);
});
