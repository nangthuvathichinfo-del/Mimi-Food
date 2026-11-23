@file:Suppress("EnumEntryName")

package app.mimi.food.ai

import com.google.firebase.ai.annotations.Generable
import com.google.firebase.ai.annotations.Guide
import kotlinx.serialization.Serializable

/**
 * FoodResult v1 — hợp đồng dùng chung cho Gemini Nano (on-device) và Gemini Cloud.
 * Bản mô tả chuẩn: docs/buildhybridai/food-result-v1.md. Mọi màn hình, USDA và log chỉ đọc kiểu này,
 * không quan tâm model nào sinh ra nó.
 *
 * Schema được sinh bởi KSP (@Generable) vì chế độ hybrid trên Android bắt buộc dùng @Generable.
 * Không có field calories: dinh dưỡng do USDA + code tính (roadmap mục 3.1).
 */
@Serializable
@Generable(description = "Structured analysis of the main food dish in a photo")
data class FoodResult(
    @Guide(description = "True if the main subject of the photo is food or a drink")
    val isFood: Boolean,
    @Guide(description = "Most likely dish name in short common English, or UNKNOWN if it cannot be identified")
    val dishName: String,
    @Guide(description = "Other plausible dish names when uncertain, otherwise empty", maxItems = 3)
    val alternatives: List<String>,
    @Guide(description = "Ingredients clearly visible in the photo, short specific English food names", maxItems = 8)
    val visibleIngredients: List<String>,
    @Guide(description = "Estimated portion for one serving")
    val portionSize: PortionSize,
    @Guide(description = "True if the user should confirm or correct the dish")
    val needsConfirmation: Boolean,
) {
    companion object {
        const val UNKNOWN = "UNKNOWN"
    }
}

/** Giá trị viết thường để khớp đúng JSON trong roadmap ("portionSize": "medium"). */
@Serializable
enum class PortionSize { small, medium, large }

/** Làm sạch đầu ra của model trước khi đưa cho UI (cắt độ dài, bỏ trùng, chuẩn hóa UNKNOWN). */
fun FoodResult.sanitized(): FoodResult {
    fun clean(s: String, max: Int) = s.trim().replace(Regex("\\s+"), " ").take(max)
    val name = clean(dishName, 80).ifBlank { FoodResult.UNKNOWN }
    val isUnknown = name.equals(FoodResult.UNKNOWN, ignoreCase = true)
    return copy(
        dishName = if (isUnknown) FoodResult.UNKNOWN else name,
        alternatives = alternatives.map { clean(it, 80) }
            .filter { it.isNotBlank() && !it.equals(name, true) && !it.equals(FoodResult.UNKNOWN, true) }
            .distinctBy { it.lowercase() }.take(3),
        visibleIngredients = visibleIngredients.map { clean(it, 40).lowercase() }
            .filter { it.isNotBlank() }.distinct().take(8),
        needsConfirmation = needsConfirmation || isUnknown,
    )
}
