/**
 * Food History (S06). Bản đầu lưu trên máy (IndexedDB) theo tài khoản; đăng xuất thì xóa.
 * Chỉ lưu sau khi người dùng xác nhận; không tạo giao dịch, không trừ kho (AC05).
 * Lưu ảnh thu nhỏ (không phải ảnh gốc) để nhận ra món.
 */
import { createStore, del, get, set } from "idb-keyval";
import { canonicalDishName } from "./dishName";
import type { InferenceStep, NutritionResult, NutritionSource } from "./types";

export type FoodHistoryRecord = {
  id: string;
  dishName: string;
  thumb?: string; // data URL JPEG nhỏ
  confirmedIngredients: { name: string; grams: number; fdcId?: number; usdaDescription?: string }[];
  nutritionResult: NutritionResult;
  sources: NutritionSource[];
  aiProvenance: InferenceStep[];
  nutritionSource: string;
  createdAt: string;
};

const store = () => createStore("mimi-food", "history");
const key = (uid: string) => `meals:${uid}`;

export async function listMeals(uid: string): Promise<FoodHistoryRecord[]> {
  // Bản ghi cũ (trước 27/11) có thể chưa chuẩn tên: chuẩn hoá khi đọc, không ghi lại.
  return ((await get<FoodHistoryRecord[]>(key(uid), store())) ?? [])
    .map((r) => ({ ...r, dishName: canonicalDishName(r.dishName) || r.dishName }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function saveMeal(uid: string, r: FoodHistoryRecord): Promise<void> {
  const all = (await get<FoodHistoryRecord[]>(key(uid), store())) ?? [];
  await set(key(uid), [r, ...all.filter((x) => x.id !== r.id)].slice(0, 200), store());
}

export async function deleteMeal(uid: string, id: string): Promise<void> {
  const all = (await get<FoodHistoryRecord[]>(key(uid), store())) ?? [];
  await set(key(uid), all.filter((x) => x.id !== id), store());
}

export async function clearMeals(uid: string): Promise<void> {
  await del(key(uid), store());
}

export async function thumbnail(blob: Blob, edge = 240): Promise<string> {
  const bmp = await createImageBitmap(blob);
  const k = Math.min(1, edge / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c.toDataURL("image/jpeg", 0.7);
}
