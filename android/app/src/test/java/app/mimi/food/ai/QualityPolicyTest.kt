package app.mimi.food.ai

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class QualityPolicyTest {
    private val good = FoodResult(true, "Grilled Chicken & Rice", emptyList(), listOf("chicken", "rice"), PortionSize.medium, false)

    @Test fun confidentResultNeedsNoCloud() {
        assertNull(QualityPolicy.reasonToEnhance(good))
        assertFalse(QualityPolicy.shouldEnhanceWithCloud(good, InferenceSourceLabel.ON_DEVICE, AiMode.PREFER_ON_DEVICE, true, true))
    }

    @Test fun unknownOnDeviceGoesToCloudWhenOnline() {
        val r = good.copy(dishName = "UNKNOWN", alternatives = listOf("Chicken Rice", "Chicken Teriyaki"))
        assertEquals(QualityPolicy.Reason.UNKNOWN_DISH, QualityPolicy.reasonToEnhance(r))
        assertTrue(QualityPolicy.shouldEnhanceWithCloud(r, InferenceSourceLabel.ON_DEVICE, AiMode.PREFER_ON_DEVICE, true, true))
    }

    @Test fun noCloudWhenOfflineDisabledOrNotPreferMode() {
        val r = good.copy(needsConfirmation = true)
        assertFalse(QualityPolicy.shouldEnhanceWithCloud(r, InferenceSourceLabel.ON_DEVICE, AiMode.PREFER_ON_DEVICE, false, true))
        assertFalse(QualityPolicy.shouldEnhanceWithCloud(r, InferenceSourceLabel.ON_DEVICE, AiMode.PREFER_ON_DEVICE, true, false))
        assertFalse(QualityPolicy.shouldEnhanceWithCloud(r, InferenceSourceLabel.ON_DEVICE, AiMode.ONLY_ON_DEVICE, true, true))
        assertFalse(QualityPolicy.shouldEnhanceWithCloud(r, InferenceSourceLabel.IN_CLOUD, AiMode.PREFER_ON_DEVICE, true, true))
    }

    @Test fun sanitizeNormalizesUnknownAndLists() {
        val r = FoodResult(true, "  unknown ", listOf("Pizza", "pizza", "UNKNOWN", ""), listOf(" Cheese", "cheese", ""), PortionSize.small, false).sanitized()
        assertEquals("UNKNOWN", r.dishName)
        assertTrue(r.needsConfirmation)
        assertEquals(listOf("Pizza"), r.alternatives)
        assertEquals(listOf("cheese"), r.visibleIngredients)
    }

    @Test fun sourceMapping() {
        assertEquals(InferenceSourceLabel.ON_DEVICE, HybridFoodEngine.sourceOf("ON_DEVICE"))
        assertEquals(InferenceSourceLabel.IN_CLOUD, HybridFoodEngine.sourceOf("IN_CLOUD"))
        assertEquals(InferenceSourceLabel.UNKNOWN, HybridFoodEngine.sourceOf(null))
    }

    @Test fun nanoErrorRetriesCloudOnlyInPreferModeAndOnline() {
        assertTrue(QualityPolicy.shouldRetryInCloud(AiMode.PREFER_ON_DEVICE, true))
        assertFalse(QualityPolicy.shouldRetryInCloud(AiMode.PREFER_ON_DEVICE, false))
        assertFalse(QualityPolicy.shouldRetryInCloud(AiMode.ONLY_ON_DEVICE, true))
        assertFalse(QualityPolicy.shouldRetryInCloud(AiMode.ONLY_IN_CLOUD, true))
    }

    @Test fun noIngredientsIsUnusable() {
        assertEquals(QualityPolicy.Reason.NO_INGREDIENTS, QualityPolicy.reasonToEnhance(good.copy(visibleIngredients = emptyList())))
    }
}
