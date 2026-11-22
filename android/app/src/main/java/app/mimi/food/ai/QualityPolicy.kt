package app.mimi.food.ai

/**
 * Mimi Quality Fallback (roadmap mục 5.2, Stage 7): Nano vẫn chạy nhưng kết quả chưa đủ tốt thì,
 * nếu có mạng, hỏi thêm Gemini Cloud. Không dùng "confidence" do model tự sinh.
 */
object QualityPolicy {
    enum class Reason { UNKNOWN_DISH, NEEDS_CONFIRMATION, NOT_FOOD, NO_INGREDIENTS, ON_DEVICE_ERROR }

    /** Lý do kết quả on-device cần Cloud kiểm tra lại, hoặc null nếu kết quả đủ dùng. */
    fun reasonToEnhance(r: FoodResult): Reason? = when {
        !r.isFood -> Reason.NOT_FOOD
        r.dishName.equals(FoodResult.UNKNOWN, ignoreCase = true) -> Reason.UNKNOWN_DISH
        r.needsConfirmation -> Reason.NEEDS_CONFIRMATION
        r.visibleIngredients.isEmpty() -> Reason.NO_INGREDIENTS
        else -> null
    }

    /** Nano lỗi hẳn (không ra kết quả) khi đang ưu tiên on-device và có mạng: chuyển ảnh lên Cloud. */
    fun shouldRetryInCloud(mode: AiMode, online: Boolean): Boolean = online && mode == AiMode.PREFER_ON_DEVICE

    fun shouldEnhanceWithCloud(
        r: FoodResult,
        source: InferenceSourceLabel,
        mode: AiMode,
        online: Boolean,
        enabled: Boolean,
    ): Boolean = enabled && online && mode == AiMode.PREFER_ON_DEVICE &&
        source == InferenceSourceLabel.ON_DEVICE && reasonToEnhance(r) != null
}
