package app.mimi.food.ai

import kotlinx.serialization.Serializable

/**
 * Ánh xạ FoodResult (hợp đồng chung Nano/Cloud) sang kiểu mà Mimi web đã có (frontend/src/food/ai/engine.ts:
 * StepResult<MealAnalysis>, StepResult<Normalized>). Web giữ nguyên luồng S01–S06; app Android chỉ thay "engine".
 *
 * Gram mỗi nguyên liệu là ƯỚC TÍNH của code từ portionSize (model không đoán gram), người dùng sửa ở S04.
 * Dinh dưỡng vẫn do USDA + code tính.
 */
object WebContract {
    /** Tổng gram ước tính cho một suất theo portionSize, chia đều cho các nguyên liệu nhìn thấy. */
    fun portionGrams(p: PortionSize): Int = when (p) {
        PortionSize.small -> 250
        PortionSize.medium -> 400
        PortionSize.large -> 600
    }

    @Serializable
    data class Ingredient(
        val displayName: String,
        val searchName: String,
        val estimatedGrams: Int,
        val preparationState: String = "unknown",
        val visibleInImage: Boolean = true,
        val needsConfirmation: Boolean = false,
    )

    /** MealAnalysis của web + các field FoodResult (web bỏ qua field lạ; dùng dần cho S04/S05). */
    @Serializable
    data class MealAnalysis(
        val dishName: String,
        val ingredients: List<Ingredient>,
        val alternatives: List<String>,
        val portionSize: String,
        val needsConfirmation: Boolean,
        val foodResult: FoodResult,
    )

    @Serializable
    data class Normalized(val searchName: String, val preparationState: String)

    @Serializable
    data class Step(
        val task: String,
        val provider: String,
        val model: String,
        val execution: String, // local | cloud | unknown
        val durationMs: Long,
        val status: String, // ok | error
        val error: String? = null,
        val at: String,
    )

    @Serializable
    data class StepResult<T>(val value: T, val step: Step)

    /** null nghĩa là không dùng được (UNKNOWN / không phải đồ ăn / không có nguyên liệu): web báo lỗi nhẹ nhàng. */
    fun toMealAnalysis(r: FoodResult): MealAnalysis? {
        if (!r.isFood || r.dishName == FoodResult.UNKNOWN || r.visibleIngredients.isEmpty()) return null
        val each = (portionGrams(r.portionSize) / r.visibleIngredients.size).coerceIn(10, 400)
        return MealAnalysis(
            dishName = r.dishName,
            ingredients = r.visibleIngredients.map { Ingredient(displayName = it, searchName = it, estimatedGrams = each) },
            alternatives = r.alternatives,
            portionSize = r.portionSize.name,
            needsConfirmation = r.needsConfirmation,
            foodResult = r,
        )
    }

    fun failureMessage(r: FoodResult): String = when {
        !r.isFood -> "This doesn't look like a meal. Try another photo or enter the food manually."
        r.dishName == FoodResult.UNKNOWN -> "We couldn't confidently identify this meal." +
            (if (r.alternatives.isNotEmpty()) " It might be: ${r.alternatives.joinToString(", ")}." else "")
        else -> "No ingredients recognized in this photo."
    }

    fun execution(s: InferenceSourceLabel) = when (s) {
        InferenceSourceLabel.ON_DEVICE -> "local"
        InferenceSourceLabel.IN_CLOUD -> "cloud"
        InferenceSourceLabel.UNKNOWN -> "unknown"
    }

    fun model(s: InferenceSourceLabel, mode: AiMode, cloudModel: String) = when (s) {
        InferenceSourceLabel.ON_DEVICE -> "Gemini Nano (Android AICore)"
        InferenceSourceLabel.IN_CLOUD -> cloudModel
        InferenceSourceLabel.UNKNOWN -> if (mode == AiMode.ONLY_IN_CLOUD) cloudModel else "Gemini Nano / $cloudModel"
    }
}
