package app.mimi.food.ai

/**
 * Mimi Quality Fallback (roadmap section 5.2, Stage 7): when Nano runs but the result is not good enough,
 * ask Gemini Cloud as well if online. Never uses a self-reported "confidence" from the model.
 */
object QualityPolicy {
    enum class Reason { UNKNOWN_DISH, NEEDS_CONFIRMATION, NOT_FOOD, NO_INGREDIENTS, ON_DEVICE_ERROR }

    /** Why the on-device result needs a Cloud re-check, or null if the result is good enough. */
    fun reasonToEnhance(r: FoodResult): Reason? = when {
        !r.isFood -> Reason.NOT_FOOD
        r.dishName.equals(FoodResult.UNKNOWN, ignoreCase = true) -> Reason.UNKNOWN_DISH
        r.needsConfirmation -> Reason.NEEDS_CONFIRMATION
        r.visibleIngredients.isEmpty() -> Reason.NO_INGREDIENTS
        else -> null
    }

    /** Nano failed outright (no result) while preferring on-device and online: send the photo to the Cloud. */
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
