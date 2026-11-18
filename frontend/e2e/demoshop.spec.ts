import { expect, test } from "@playwright/test";

// Chốt 14/11: ở Mỹ, Buy online là shop ảo Mimi Demo Shop, bán mọi món có giá khảo được
// (Channel3, Gemini, hóa đơn cũ), có dòng báo demo, nơi bán và nguồn của từng giá.
test("Buy online: Mimi Demo Shop bán mọi món có giá, thanh toán sandbox, giao hàng tự chạy", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("/?ui=vi&uiv2=1");
  await page.locator("input[type=email]").fill("lan@gmail.com");
  await page.locator("input").nth(1).fill("Lan");
  await page.getByRole("button", { name: "Nhận link đăng nhập" }).click();
  await page.getByText("Mở link (bản thử)").click();
  await page.getByText("Chào Lan!").waitFor();
  const go = (path: string) =>
    page.evaluate((p) => {
      history.pushState({}, "", p);
      dispatchEvent(new PopStateEvent("popstate"));
    }, path);
  await go("/settings/language");
  await page.getByRole("combobox", { name: /Quốc gia/ }).selectOption("US");
  await page.waitForTimeout(500);

  await go("/plan/online");
  await expect(page.getByText("Cửa hàng: Mimi Demo Shop")).toBeVisible();
  await expect(page.getByRole("note")).toContainText("không có hàng thật được giao");
  // Nước rửa chén: giá Channel3 (Walmart) có link nguồn; sữa tươi: chỉ có giá Gemini, vẫn bán.
  const soap = page.locator(".plan-row--online", { hasText: "Nước rửa chén" });
  await expect(soap.getByText(/Giá theo Walmart · Channel3/)).toBeVisible();
  await expect(soap.getByRole("link", { name: "Xem nguồn" })).toHaveAttribute("href", /buy\.trychannel3\.com/);
  await expect(page.locator(".plan-row--online", { hasText: "Sữa tươi" }).getByText(/Gemini tìm web/)).toBeVisible();

  // Giao hàng giả lập trong vài phút: không hỏi lại vì giao trễ.
  await expect(page.getByText("Cần bạn xem lại")).toHaveCount(0);
  await page.getByRole("button", { name: "Thanh toán (giả lập PayPal sandbox)" }).click();
  await page.waitForURL(/\/orders\/o-/);
  await expect(page.getByRole("heading", { name: "Đã thanh toán" })).toBeVisible();
  await expect(page.getByText("Cửa hàng: Mimi Demo Shop")).toBeVisible();
});
