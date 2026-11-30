import { expect, test } from "@playwright/test";

// Mimi Scan Food: nút "Chụp ảnh" mở camera ngay trong app, giống Mimi Scan Receipt (không mở hộp chọn tệp).
test.use({
  permissions: ["camera"],
  launchOptions: {
    ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}),
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  },
});

test("Scan Food: Chụp ảnh mở camera trong app, chụp xong có ảnh để phân tích", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let chooser = false;
  page.on("filechooser", () => { chooser = true; });
  await page.goto("/?ui=vi");
  await page.locator("input[type=email]").fill("lan@gmail.com");
  await page.locator("input").nth(1).fill("Lan");
  await page.getByRole("button", { name: "Nhận link đăng nhập" }).click();
  await page.getByText("Mở link (bản thử)").click();
  await page.getByText("QUÉT", { exact: true }).click();
  await page.getByRole("link", { name: /^Quét món ăn/ }).click();

  await page.getByRole("button", { name: "Chụp ảnh" }).click();
  const cam = page.getByRole("dialog");
  await expect(cam.locator("video")).toBeVisible();
  await expect.poll(() => cam.locator("video").evaluate((v: HTMLVideoElement) => v.videoWidth)).toBeGreaterThan(0);
<<<<<<< HEAD
  // Không phần nào của màn món ăn (khung xem trước, nút) được đè lên camera.
  const onTop = await page.evaluate(() => {
    const v = document.querySelector("[role=dialog] video")!.getBoundingClientRect();
    const el = document.elementFromPoint(v.left + v.width / 2, v.top + v.height / 2);
    return Boolean(el?.closest("[role=dialog]"));
  });
  expect(onTop).toBe(true);
=======
>>>>>>> origin/claude/project-thread-jbn4zc
  await cam.getByRole("button", { name: "Chụp ảnh" }).click();

  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".food__preview img")).toBeVisible();
  await expect(page.getByRole("button", { name: "Phân tích món" })).toBeVisible();
  expect(chooser).toBe(false);
  expect(errors).toEqual([]);
});

test("Scan Food: đóng camera thì quay lại màn chọn ảnh", async ({ page }) => {
  await page.goto("/?ui=vi");
  await page.locator("input[type=email]").fill("lan@gmail.com");
  await page.locator("input").nth(1).fill("Lan");
  await page.getByRole("button", { name: "Nhận link đăng nhập" }).click();
  await page.getByText("Mở link (bản thử)").click();
  await page.getByText("QUÉT", { exact: true }).click();
  await page.getByRole("link", { name: /^Quét món ăn/ }).click();
  await page.getByRole("button", { name: "Chụp ảnh" }).click();
  await page.getByRole("button", { name: "Đóng camera" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Chọn từ thư viện" })).toBeVisible();
});
