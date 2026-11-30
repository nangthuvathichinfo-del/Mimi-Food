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

// 30/11: tắt mạng trên máy không có Nano, màn phân tích quay mãi. Giờ báo ngay, không gọi app.
test("App Android: mất mạng, không có Nano thì báo ngay thay vì quay mãi", async ({ page, context }) => {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__nativeCalls = [] as string[];
    w.mimiNativeAI = {
      run: (task: string) => { (w.__nativeCalls as string[]).push(task); return new Promise(() => {}); }, // treo như SDK không có mạng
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
  // Tải trước chunk AI khi còn mạng (bản thật: service worker đã lưu sẵn).
  await page.evaluate(() => import("/src/food/ai/engine.ts").catch(() => null));
  await context.setOffline(true);
  await page.getByRole("button", { name: "Phân tích món" }).click();
  await expect(page.getByRole("alert")).toContainText("offline", { timeout: 5_000 });
  const calls = await page.evaluate(() => (window as unknown as { __nativeCalls: string[] }).__nativeCalls);
  expect(calls).toEqual([]);
  await context.setOffline(false);
});

// 30/11: mở app là kiểm tra Gemini Nano và yêu cầu Android tải luôn, chưa cần vào Scan Food.
test("App Android: mở app là yêu cầu tải Gemini Nano, Scan Food hiện tiến độ", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__downloads = 0;
    w.mimiNativeAI = {
      run: () => new Promise(() => {}),
      info: () => ({ platform: "android", mode: "PREFER_ON_DEVICE", device: "test", app: "0.7" }),
      nanoStatus: () => Promise.resolve("DOWNLOADABLE"),
      nanoDownload: (onProgress: (p: number) => void) => {
        w.__downloads = (w.__downloads as number) + 1;
        setTimeout(() => onProgress(42), 50);
        return new Promise(() => {}); // tải chưa xong
      },
    };
  });
  await page.goto("/?ui=vi");
  await expect.poll(() => page.evaluate(() => (window as unknown as { __downloads: number }).__downloads)).toBe(1);
  await page.locator("input[type=email]").fill("lan@gmail.com");
  await page.locator("input").nth(1).fill("Lan");
  await page.getByRole("button", { name: "Nhận link đăng nhập" }).click();
  await page.getByText("Mở link (bản thử)").click();
  await page.getByText("QUÉT", { exact: true }).click();
  await page.getByRole("link", { name: /^Quét món ăn/ }).click();
  await expect(page.locator(".food__nano")).toContainText("42");
  expect(await page.evaluate(() => (window as unknown as { __downloads: number }).__downloads)).toBe(1);
});
