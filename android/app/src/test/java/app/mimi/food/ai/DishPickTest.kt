package app.mimi.food.ai

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

/** Prompt dish-pick-v1 phải giống hệt dishPickPrompt() của web (frontend/e2e/dishname.spec.ts kiểm cùng câu). */
class DishPickTest {
    private val input = DishPick.Input(
        ingredients = listOf("egg", "bacon"),
        aiName = "Breakfast",
        candidates = listOf(DishPick.Candidate("Bacon and Egg Sandwich", listOf("bread", "egg", "bacon"))),
    )

    @Test
    fun promptMatchesWeb() {
        assertEquals(
            "A food photo shows these ingredients: egg, bacon.\n" +
                "It was first named \"Breakfast\".\n" +
                "Which dish below is the closest match? Judge by the main ingredients. " +
                "Answer with its number in 'choice', or 0 if none of them fits.\n" +
                "1. Bacon and Egg Sandwich (main ingredients: bread, egg, bacon)",
            DishPick.prompt(input),
        )
    }

    @Test
    fun choiceMustBeInRange() {
        assertEquals(0, DishPick.validChoice(0, 1))
        assertEquals(1, DishPick.validChoice(1, 1))
        assertThrows(IllegalArgumentException::class.java) { DishPick.validChoice(2, 1) }
        assertThrows(IllegalArgumentException::class.java) { DishPick.validChoice(-1, 1) }
    }
}
