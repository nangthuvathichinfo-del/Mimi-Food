import { expect, test } from "@playwright/test";

// Lỗi 3: bấm Recurring bills ở biểu đồ Sổ chi tiêu thì Lịch sử mở ra đã lọc định kỳ đúng tháng,
// và tổng các dòng khớp số ở biểu đồ.
test("Recurring bills ở biểu đồ mở Lịch sử định kỳ đúng tháng, tổng khớp", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/?ui=vi");
  await page.locator("input[type=email]").fill("lan@gmail.com");
  await page.locator("input").nth(1).fill("Lan");
  await page.getByRole("button", { name: "Nhận link đăng nhập" }).click();
  await page.getByText("Mở link (bản thử)").click();
  await expect(page.getByText("Chào Lan!")).toBeVisible();

  await page.goto("/spending");
  const row = page.locator("a.donut22__row");
  await expect(row).toBeVisible();
  const digits = (s: string) => Number(s.replace(/\D/g, ""));
  const chart = digits((await row.innerText()).split("\n").pop() ?? "");
  await row.click();

  await expect(page).toHaveURL(/tab=history&kind=recurring&month=\d{4}-\d{2}/);
  await expect(page.getByRole("button", { name: /Định kỳ|Recurring/ })).toHaveAttribute("aria-pressed", "true");
  const amounts = await page.locator(".ph15__list .ph15__row > .num").allInnerTexts();
  const sum = amounts.reduce((a, t) => a + digits(t), 0);
  expect(chart).toBeGreaterThan(0);
  expect(sum).toBe(chart);
  expect(errors).toEqual([]);
});
