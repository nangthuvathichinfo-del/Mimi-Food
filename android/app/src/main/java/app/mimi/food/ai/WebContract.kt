package app.mimi.food.ai

import kotlinx.serialization.Serializable

/**
 * Maps FoodResult (shared Nano/Cloud contract) to the types Mimi web already has (frontend/src/food/ai/engine.ts:
 * StepResult<MealAnalysis>, StepResult<Normalized>). The web keeps its S01–S06 flow; the Android app only swaps the "engine".
 *
 * Grams per ingredient are ESTIMATED by code from portionSize (the model does not guess grams); the user edits them on S04.
 * Nutrition is still computed by USDA + code.
 */
object WebContract {
    /** Estimated total grams for one serving by portionSize. */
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

    /** Grams for a MEDIUM serving of common ingredients (same as TYPICAL_GRAMS in frontend/src/food/ai/foodResult.ts). */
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
     * Grams per ingredient: known ingredients from the table (×0.7 small, ×1.4 large); the rest of the serving
     * is split among unknown ones. Only a starting point for the user to edit on S04.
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

    /** The web's MealAnalysis + FoodResult fields (the web ignores unknown fields; used gradually by S04/S05). */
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

    /** null means unusable (UNKNOWN / not food / no ingredients): the web shows a gentle error. */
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
