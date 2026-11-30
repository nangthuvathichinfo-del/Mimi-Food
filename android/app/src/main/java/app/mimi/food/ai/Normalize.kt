@file:Suppress("EnumEntryName")

package app.mimi.food.ai

import com.google.firebase.ai.annotations.Generable
import com.google.firebase.ai.annotations.Guide
import kotlinx.serialization.Serializable

/**
 * Mimi web's "ingredient-normalization" text task (pipeline.ts): ingredient name → USDA search name
 * + raw/cooked. Lightweight, runs well on Gemini Nano. Same schema for Nano and Cloud.
 */
@Serializable
enum class PreparationState { raw, cooked, unknown }

@Serializable
@Generable(description = "One normalized ingredient")
data class NormalizedItem(
    @Guide(description = "Short generic English name for a USDA FoodData Central search, e.g. white rice cooked")
    val searchName: String,
    @Guide(description = "Whether the food is raw or cooked; unknown when unsure")
    val preparationState: PreparationState,
) {
    companion object
}

@Serializable
@Generable(description = "Normalized ingredients, exactly one per input line, same order")
data class NormalizedList(
    @Guide(description = "One item per input ingredient, in the same order", maxItems = 15)
    val items: List<NormalizedItem>,
) {
    companion object
}
