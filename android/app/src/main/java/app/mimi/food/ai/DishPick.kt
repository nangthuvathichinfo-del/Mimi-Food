package app.mimi.food.ai

import com.google.firebase.ai.annotations.Generable
import com.google.firebase.ai.annotations.Guide
import kotlinx.serialization.Serializable

/**
 * Mimi web's "dish-pick" text task (frontend/src/food/dishPick.ts): the web pre-filters 5–8 dishes from the
 * FNDDS list by visible ingredients, and the AI only picks an index (0 = none fits). No image is sent.
 * The prompt must be identical to dishPickPrompt() on the web: change both together and bump VERSION.
 */
object DishPick {
    const val VERSION = "dish-pick-v1"
    const val MAX_CANDIDATES = 8

    @Serializable
    data class Candidate(val name: String, val ingredients: List<String> = emptyList())

    @Serializable
    data class Input(val ingredients: List<String>, val aiName: String, val candidates: List<Candidate>)

    fun prompt(input: Input): String =
        "A food photo shows these ingredients: " + input.ingredients.joinToString(", ") { it.take(60) } + ".\n" +
            "It was first named \"${input.aiName.take(80)}\".\n" +
            "Which dish below is the closest match? Judge by the main ingredients. " +
            "Answer with its number in 'choice', or 0 if none of them fits.\n" +
            input.candidates.take(MAX_CANDIDATES).mapIndexed { i, c ->
                "${i + 1}. ${c.name} (main ingredients: ${c.ingredients.take(5).joinToString(", ")})"
            }.joinToString("\n")

    /** Keep the AI's number if valid (0..number of dishes); otherwise report an error so the web keeps the image-step name. */
    fun validChoice(choice: Int, candidates: Int): Int {
        require(choice in 0..minOf(candidates, MAX_CANDIDATES)) { "Dish choice out of range: $choice" }
        return choice
    }
}

@Serializable
@Generable(description = "The chosen dish")
data class DishChoice(
    @Guide(description = "Number of the chosen dish, or 0 if none fits")
    val choice: Int,
) {
    companion object
}
