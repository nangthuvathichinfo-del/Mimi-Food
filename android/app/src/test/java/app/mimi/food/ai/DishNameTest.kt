package app.mimi.food.ai

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Tên bữa chung (Breakfast, Lunch…) không dùng làm tên món (30/11), giống test web dishname.spec.ts. */
class DishNameTest {
    private val base = FoodResult(true, "Breakfast", emptyList(), listOf("eggs", "grapes", "broccoli", "carrot sticks"), PortionSize.small, false)

    @Test fun detectsGenericMealWordsOnly() {
        listOf("Breakfast", "lunch", "Kids Lunch", "Healthy Meal", "Snack", "Lunchbox", "Bento Box").forEach { assertTrue(it, isGenericDishName(it)) }
        listOf("American Breakfast", "Breakfast Burrito", "Eggs on Toast").forEach { assertFalse(it, isGenericDishName(it)) }
    }

    @Test fun genericNameReplacedFromIngredientsAndNeedsConfirmation() {
        val r = base.sanitized()
        assertEquals("Eggs with Grapes and Broccoli", r.dishName)
        assertTrue(r.needsConfirmation)
    }

    @Test fun genericNamePrefersRealAlternative() {
        val r = base.copy(dishName = "Lunch", alternatives = listOf("Snack", "Kids Bento with Eggs")).sanitized()
        assertEquals("Kids Bento with Eggs", r.dishName)
        assertTrue(r.alternatives.isEmpty())
    }

    @Test fun realDishNameUntouched() {
        val r = base.copy(dishName = "American Breakfast").sanitized()
        assertEquals("American Breakfast", r.dishName)
        assertFalse(r.needsConfirmation)
    }
}
