package app.mimi.food.ai

import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class WebContractTest {
    private val r = FoodResult(true, "Grilled Chicken & Rice", emptyList(), listOf("chicken", "rice", "lettuce", "tomato"), PortionSize.medium, false)

    @Test fun mapsFoodResultToWebMealAnalysis() {
        val m = WebContract.toMealAnalysis(r)!!
        assertEquals("Grilled Chicken & Rice", m.dishName)
        assertEquals(4, m.ingredients.size)
        assertEquals(100, m.ingredients[0].estimatedGrams) // 400 g medium / 4
        assertEquals("chicken", m.ingredients[0].searchName)
    }

    @Test fun unusableResultsBecomeFailures() {
        assertNull(WebContract.toMealAnalysis(r.copy(isFood = false)))
        assertNull(WebContract.toMealAnalysis(r.copy(dishName = "UNKNOWN", alternatives = listOf("Burrito"))))
        assertTrue(WebContract.failureMessage(r.copy(dishName = "UNKNOWN", alternatives = listOf("Burrito"))).contains("Burrito"))
    }

    @Test fun stepResultJsonMatchesWebShape() {
        val step = WebContract.Step("image-analysis", "Firebase AI Logic · Android", "Gemini Nano (Android AICore)", "local", 1200, "ok", null, "2026-11-22T00:00:00Z")
        val s = Json { encodeDefaults = true; explicitNulls = false }.encodeToString(
            WebContract.StepResult.serializer(WebContract.MealAnalysis.serializer()),
            WebContract.StepResult(WebContract.toMealAnalysis(r)!!, step),
        )
        assertTrue(s.contains("\"execution\":\"local\""))
        assertTrue(s.contains("\"estimatedGrams\":100"))
        assertTrue(s.contains("\"dishName\":\"Grilled Chicken & Rice\""))
    }
}
