/**
 * Lỗi AI dễ hiểu cho người dùng (roadmap Stage 13). Chi tiết kỹ thuật vẫn nằm trong step.error ở S05.
 * Lỗi đã thân thiện (không phải đồ ăn, không nhận ra món, quá thời gian) thì giữ nguyên.
 */
export function friendlyAIError(cause: unknown): string {
  const raw = cause instanceof Error ? cause.message : String(cause);
  const m = raw.toLowerCase();
  if (raw.startsWith("You're offline")) return raw;
  if (typeof navigator !== "undefined" && navigator.onLine === false)
    return "You're offline, and this device can't analyze the photo on its own. Connect to the internet and try again.";
  if (m.includes("app-check") || m.includes("app check") || m.includes("appcheck"))
    return "Mimi couldn't verify this app with Firebase App Check. Reload the page and try again.";
  if (m.includes("failed to fetch") || m.includes("network") || m.includes("fetch-error"))
    return "Mimi couldn't reach the AI service. Check your connection and try again.";
  if (m.includes("429") || m.includes("quota") || m.includes("resource_exhausted") || m.includes("rate limit"))
    return "The AI service is busy right now. Wait a moment and try again.";
  if (m.includes("has not been used") || m.includes("is disabled") || m.includes("api-not-enabled") || m.includes("permission_denied") || m.includes("403"))
    return "The AI service isn't set up for this app yet (Firebase AI Logic). Ask the admin to enable it.";
  if (m.includes("not found") && m.includes("model")) return "The AI model isn't available right now. Try again later.";
  return raw;
}
