import { expect, test } from "@playwright/test";

// #BuildHybridAI: Mimi AI Scan → Scan Food → Review → Result → Food History, trên bản thử.
// Bản thử dùng AI giả và USDA giả: giao diện phải ghi "Dữ liệu mẫu", không bao giờ ghi "Trên máy".
test("Scan Food: chọn luồng, sửa nguyên liệu, tính dinh dưỡng, lưu và xóa", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/?ui=vi");
  await page.locator("input[type=email]").fill("lan@gmail.com");
  await page.locator("input").nth(1).fill("Lan");
  await page.getByRole("button", { name: "Nhận link đăng nhập" }).click();
  await page.getByText("Mở link (bản thử)").click();
  await expect(page.getByText("Chào Lan!")).toBeVisible();

  // S01
  await page.getByText("QUÉT", { exact: true }).click();
  await expect(page.getByRole("heading", { name: "Mimi AI Scan" })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Quét hóa đơn/ })).toBeVisible();
  await page.getByRole("link", { name: /^Quét món ăn/ }).click();

  // S02: ảnh sai loại bị từ chối rõ ràng
  const lib = page.locator("input[type=file]").nth(1);
  // Checklist bảo mật test 6: file giả MIME (đuôi .jpg, khai image/jpeg nhưng nội dung không phải ảnh) bị chặn trước AI.
  await lib.setInputFiles({ name: "fake.jpg", mimeType: "image/jpeg", buffer: Buffer.from("<script>alert(1)</script>") });
  await expect(page.getByRole("alert")).toContainText("không phải ảnh");
  await lib.setInputFiles({ name: "a.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
  await expect(page.getByRole("alert")).toContainText("không phải ảnh");
  const shot = await page.screenshot({ type: "jpeg" });
  await lib.setInputFiles({ name: "meal.jpg", mimeType: "image/jpeg", buffer: shot });
  await page.getByRole("button", { name: "Phân tích món" }).click();

  // S04
  await expect(page.getByRole("heading", { name: "Xem lại nguyên liệu" })).toBeVisible();
  await expect(page.getByText("Trên máy")).toHaveCount(0);
  await expect(page.locator(".food__exec--mock").first()).toBeVisible();
  // Stage 9: Mimi nhận ra … [Đúng rồi] [Sửa]
  await expect(page.getByText("Mimi nhận ra:")).toBeVisible();
  await page.getByRole("button", { name: "Đúng rồi" }).click();
  await expect(page.getByRole("button", { name: "Đã xác nhận" })).toBeVisible();
  const row = (name: string) => page.locator(".food__row").filter({ has: page.locator(".food__line-main b", { hasText: new RegExp(`^${name}$`) }) });
  const butter = row("Butter");
  await expect(butter).toContainText("Xác nhận giúp");
  // Mỗi nguyên liệu một dòng; bấm Sửa mới mở ô tên và bản ghi USDA.
  await expect(butter.locator(".food__usda")).toHaveCount(0);
  await butter.getByRole("button", { name: /^Sửa nguyên liệu/ }).click();
  await expect(butter.locator(".food__usda")).toBeVisible();
  await expect(butter.locator("input[type=checkbox]")).not.toBeChecked();
  await page.getByRole("button", { name: "Tính dinh dưỡng" }).click();

  // S05: trứng 100 g + bacon 30 g + bánh mì 60 g (bơ chưa xác nhận nên không tính), số liệu mẫu
  await expect(page.getByRole("heading", { name: "American Breakfast" })).toBeVisible();
  await expect(page.locator(".food__card--kcal b")).toHaveText("486 kcal");
  await expect(page.getByText("Mimi đã phân tích bữa này thế nào")).toBeVisible();

  // Sửa gram thì tính lại (AC03): bánh mì 60 → 30 g
  await page.getByRole("button", { name: "Sửa nguyên liệu" }).click();
  const toast = row("Toast");
  await toast.locator('input[type="number"]').fill("30");
  await page.getByRole("button", { name: "Tính dinh dưỡng" }).click();
  await expect(page.locator(".food__card--kcal b")).toHaveText("399 kcal");

  // Lưu (AC05) rồi xóa
  await page.getByRole("button", { name: "Lưu bữa ăn" }).click();
  await expect(page.getByRole("button", { name: /Đã lưu/ })).toBeVisible();
  await page.goto("/food/history?ui=vi");
  await expect(page.getByText("American Breakfast")).toBeVisible();
  await page.getByText("American Breakfast").click();
  await page.getByRole("button", { name: "Xóa" }).click();
  await expect(page.getByText("Chưa lưu bữa nào.")).toBeVisible();
  expect(errors).toEqual([]);
});

// Stage 10: Hôm nay ăn gì? — profile + gợi ý (dữ liệu mẫu) + ước tính dinh dưỡng qua USDA (mẫu).
test("Hôm nay ăn gì: gợi ý món và ước tính dinh dưỡng", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/?ui=vi");
  await page.locator("input[type=email]").fill("lan@gmail.com");
  await page.locator("input").nth(1).fill("Lan");
  await page.getByRole("button", { name: "Nhận link đăng nhập" }).click();
  await page.getByText("Mở link (bản thử)").click();
  await page.getByRole("link", { name: "Hôm nay ăn gì?" }).click();
  await expect(page.getByText("Sắp ra mắt")).toHaveCount(0);
  // 5 món chọn sẵn theo tài liệu yêu cầu: nguyên liệu + gram, cách làm, dinh dưỡng USDA khi bấm xem.
  await expect(page.locator(".food__pick")).toHaveCount(5);
  const first = page.locator(".food__pick").first();
  await expect(first).toContainText("Eggs on Toast");
  await first.getByText("Nguyên liệu và cách làm").click();
  await expect(first.locator(".food__pick-steps li")).toHaveCount(4);
  await first.getByRole("button", { name: "Xem dinh dưỡng (USDA)" }).click();
  await expect(first.locator(".food__idea-n")).toContainText("Năng lượng");
  await expect(first.locator(".food__pick-ing")).toContainText("FDC 9000001");
  await page.getByPlaceholder("ví dụ: nhiều đạm").fill("high protein");
  await page.getByRole("button", { name: "Gợi ý món" }).click();
  await expect(page.getByText("Chicken & Rice with Broccoli")).toBeVisible();
  await expect(page.locator(".food__exec--mock").first()).toBeVisible();
  await page.getByRole("button", { name: "Ước tính dinh dưỡng (USDA)" }).first().click();
  await expect(page.locator(".food__ideas").nth(1).locator(".food__idea-n").first()).toContainText("Năng lượng");
  expect(errors).toEqual([]);
});
