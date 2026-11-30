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

/**
 * Tên bữa chung không phải tên món (30/11, giống isGenericDishName bên web): "Breakfast", "Kids Lunch"…
 * Không chặn tên món thật như "American Breakfast", "Breakfast Burrito".
 */
private val GENERIC_DISH = Regex(
    "^(?:(?:a|an|the)\\s+)?(?:(?:healthy|kids?|kid's|children's|toddler|baby|school|light|simple|mixed|balanced|quick|morning|packed)\\s+)?" +
        "(?:breakfast|brunch|lunch|dinner|supper|snacks?|meals?|food|foods|dish|plate|lunch\\s*box|lunchbox|bento(?:\\s+box)?)$",
    RegexOption.IGNORE_CASE,
)

fun isGenericDishName(name: String): Boolean = GENERIC_DISH.matches(name.trim().trimEnd('.', '!'))

/** Tên ghép từ 2–3 nguyên liệu nhìn thấy: eggs, grapes, broccoli → "Eggs with Grapes and Broccoli" (web chuẩn hoá tiếp). */
fun nameFromIngredients(items: List<String>): String {
    val xs = items.take(3).map { w -> w.split(" ").joinToString(" ") { it.replaceFirstChar(Char::uppercaseChar) } }
    return when (xs.size) {
        0 -> ""
        1 -> xs[0]
        else -> "${xs[0]} with ${xs.drop(1).joinToString(" and ")}"
    }
}

/** Làm sạch đầu ra của model trước khi đưa cho UI (cắt độ dài, bỏ trùng, chuẩn hóa UNKNOWN, chặn tên bữa chung). */
fun FoodResult.sanitized(): FoodResult {
    fun clean(s: String, max: Int) = s.trim().replace(Regex("\\s+"), " ").take(max)
    val ingredients = visibleIngredients.map { clean(it, 40).lowercase() }
        .filter { it.isNotBlank() }.distinct().take(8)
    val alts = alternatives.map { clean(it, 80) }
        .filter { it.isNotBlank() && !it.equals(FoodResult.UNKNOWN, true) && !isGenericDishName(it) }
        .toMutableList()
    var name = clean(dishName, 80).ifBlank { FoodResult.UNKNOWN }
    val generic = isGenericDishName(name)
    if (generic) name = alts.removeFirstOrNull() ?: nameFromIngredients(ingredients).ifBlank { FoodResult.UNKNOWN }
    val isUnknown = name.equals(FoodResult.UNKNOWN, ignoreCase = true)
    return copy(
        dishName = if (isUnknown) FoodResult.UNKNOWN else name,
        alternatives = alts.filter { !it.equals(name, true) }.distinctBy { it.lowercase() }.take(3),
        visibleIngredients = ingredients,
        needsConfirmation = needsConfirmation || isUnknown || generic,
    )
}
