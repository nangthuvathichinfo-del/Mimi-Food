import { expect, test } from "@playwright/test";

// Channel3: chỉ ở Mỹ, chỉ đồ dùng nhà, thuốc, đồ trẻ em; giá hiện cạnh giá Gemini ở bước So sánh giá.
test("So sánh giá: Mỹ có giá Channel3 cho đồ dùng nhà, Việt Nam không có", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("/?ui=vi&uiv2=1");
  await page.locator("input[type=email]").fill("lan@gmail.com");
  await page.locator("input").nth(1).fill("Lan");
  await page.getByRole("button", { name: "Nhận link đăng nhập" }).click();
  await page.getByText("Mở link (bản thử)").click();
  await page.getByText("Chào Lan!").waitFor();

  // Bản thử giữ dữ liệu trong bộ nhớ: chuyển màn trong app, không tải lại trang.
  const go = (path: string) =>
    page.evaluate((p) => {
      history.pushState({}, "", p);
      dispatchEvent(new PopStateEvent("popstate"));
    }, path);
  await go("/plan/default/compare");
  await expect(page.locator(".cmpi22").first()).toBeVisible();
  // Luôn hiện đủ 3 nguồn (13/11): Channel3 vẫn có dòng, nhưng không có giá và nói rõ lý do.
  await expect(page.locator(".cmpi22 [role=radio]").getByText(/Channel3/)).toHaveCount(0);
  await expect(page.locator(".cmpi22").first().getByText("Chỉ có cho tài khoản ở Mỹ (Cài đặt, Quốc gia)")).toBeVisible();

  await go("/settings/language");
  await page.getByRole("combobox", { name: /Quốc gia/ }).selectOption("US");
  await page.waitForTimeout(500);
  await go("/plan/default/compare");
  const soap = page.locator(".cmpi22", { hasText: "Nước rửa chén" });
  await expect(soap.locator("[role=radio]").getByText(/Channel3/)).toBeVisible();
  await soap.getByRole("button", { name: "Chi tiết giá ở Walmart" }).first().click();
  const open = page.getByRole("link", { name: "Mở trang sản phẩm" });
  await expect(open).toHaveAttribute("rel", "noopener noreferrer");
  await expect(page.getByText("buy.trychannel3.com")).toBeVisible();
  await page.getByRole("button", { name: "Đóng" }).first().click();
  const milk = page.locator(".cmpi22", { hasText: "Sữa tươi" });
  await expect(milk.locator("[role=radio]").getByText(/Channel3/)).toHaveCount(0);
  await expect(milk.getByText("Chỉ có đồ gia dụng, vệ sinh, chăm sóc cá nhân, đồ em bé")).toBeVisible();
});

// Lỗi 14/11 (patch 0025): ô Thêm sản phẩm của tài khoản Mỹ luôn có hàng gợi ý món Channel3.
test("Thêm sản phẩm: tài khoản Mỹ thấy gợi ý món Channel3, thêm được", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("/?ui=en&uiv2=1");
  await page.locator("input[type=email]").fill("lan@gmail.com");
  await page.locator("input").nth(1).fill("Lan");
  await page.getByRole("button", { name: "Continue with email" }).click();
  await page.getByText(/Open link/).click();
  await page.waitForTimeout(1000);
  const go = (path: string) =>
    page.evaluate((p) => {
      history.pushState({}, "", p);
      dispatchEvent(new PopStateEvent("popstate"));
    }, path);
  await go("/settings/language");
  await page.getByRole("combobox", { name: /Country/ }).selectOption("US");
  await page.waitForTimeout(500);
  await go("/plan/default/add");
  await page.getByRole("button", { name: /Add items/ }).first().click();
  await page.getByRole("button", { name: /Add a product/ }).click();
  const row = page.locator(".c3sug");
  await expect(row).toBeVisible();
  await expect(row.getByRole("button", { name: "Toilet paper" })).toBeVisible();
  await row.getByRole("button", { name: "Trash bags" }).click();
  await expect(row.getByRole("button", { name: "Trash bags" })).toHaveAttribute("aria-pressed", "true");
});
