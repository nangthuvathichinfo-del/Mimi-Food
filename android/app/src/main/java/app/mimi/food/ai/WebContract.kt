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
    /** Tổng gram ước tính cho một suất theo portionSize. */
    fun portionGrams(p: PortionSize): Int = when (p) {
        PortionSize.small -> 250
        PortionSize.medium -> 400
        PortionSize.large -> 600
    }

    private fun scale(p: PortionSize) = when (p) {
        PortionSize.small -> 0.7
        PortionSize.medium -> 1.0
        PortionSize.large -> 1.4
    }

    /** Gram một suất VỪA của nguyên liệu hay gặp (giống TYPICAL_GRAMS ở frontend/src/food/ai/foodResult.ts). */
    private val typicalGrams: List<Pair<Regex, Int>> = listOf(
        "\\b(garlic|ginger|herb|parsley|cilantro|basil|oregano|thyme|rosemary|dill|mint|chive|scallion|green onion|spring onion|spice|black pepper|chili flake|salt|seasoning|sesame|seeds?)" to 5,
        "\\b(chili|chile|jalape)" to 10,
        "\\b(broth|stock|soup)" to 250,
        "\\b(rice|pasta|spaghetti|noodle|quinoa|mashed potato|fries|french fries|potato)" to 150,
        "\\b(chicken|beef|steak|pork|turkey|salmon|fish|tuna|shrimp|tofu|lamb|meatball|patty|sausage)" to 120,
        "\\b(bacon|ham)" to 30,
        "\\b(egg)" to 50,
        "\\b(bread|toast|bun|tortilla|bagel|pancake|waffle|biscuit|muffin)" to 60,
        "\\b(cheese)" to 30,
        "\\b(lettuce|spinach|arugula|greens|kale|cabbage)" to 30,
        "\\b(tomato|cucumber|onion|pepper|carrot|broccoli|corn|peas|beans|mushroom|zucchini|avocado|vegetable)" to 60,
        "\\b(sauce|dressing|gravy|ketchup|mayo|mayonnaise|salsa|syrup|butter|oil)" to 15,
        "\\b(fruit|apple|banana|berries|strawberr|blueberr|orange|grape)" to 80,
    ).map { (re, g) -> Regex(re) to g }

    /**
     * Gram từng nguyên liệu: nguyên liệu quen theo bảng (×0.7 small, ×1.4 large), phần còn lại của suất
     * chia cho nguyên liệu lạ. Chỉ là điểm khởi đầu để người dùng sửa ở S04.
     */
    fun estimateGrams(ingredients: List<String>, portion: PortionSize): List<Int> {
        val k = scale(portion)
        val known = ingredients.map { n -> typicalGrams.firstOrNull { it.first.containsMatchIn(n.lowercase()) }?.second }
        val knownTotal = known.sumOf { it ?: 0 } * k
        val unknown = known.count { it == null }
        val rest = maxOf(unknown * 40.0, portionGrams(portion) - knownTotal)
        return known.map { g -> Math.round((if (g != null) g * k else rest / unknown).coerceIn(10.0, 400.0)).toInt() }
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
    data class StepResult<T>(val value: T, val step: Step, val earlierSteps: List<Step>? = null)

    /** null nghĩa là không dùng được (UNKNOWN / không phải đồ ăn / không có nguyên liệu): web báo lỗi nhẹ nhàng. */
    fun toMealAnalysis(r: FoodResult): MealAnalysis? {
        if (!r.isFood || r.dishName == FoodResult.UNKNOWN || r.visibleIngredients.isEmpty()) return null
        val grams = estimateGrams(r.visibleIngredients, r.portionSize)
        return MealAnalysis(
            dishName = r.dishName,
            ingredients = r.visibleIngredients.mapIndexed { i, n -> Ingredient(displayName = n, searchName = n, estimatedGrams = grams[i]) },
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
