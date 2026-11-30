import { expect, test } from "@playwright/test";

// 30/11: mất mạng ở màn xem lại thì báo rõ lý do, giữ nguyên liệu, có mạng lại thì tự ghép USDA và tự tính.
test("Scan Food: mất mạng lúc tính dinh dưỡng, có mạng lại thì tự tính", async ({ page, context }) => {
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

  await context.setOffline(true);
  await page.getByRole("button", { name: "Tính dinh dưỡng" }).click();
  await expect(page.getByRole("alert")).toContainText("sẽ tự tính khi có mạng lại");
  await expect(page.getByRole("alert")).not.toHaveText(/^offline$/);

  await context.setOffline(false);
  await expect(page.getByRole("heading", { name: "American Breakfast" })).toBeVisible();
  await expect(page.locator(".food__card--kcal b")).toHaveText("486 kcal");
});
