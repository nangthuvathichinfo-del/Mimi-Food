package app.mimi.food.ai

/**
 * Prompt v1 (roadmap mục 4): ngắn, ràng buộc, cùng một câu cho Nano và Cloud.
 * Đổi nội dung thì tăng FOOD_VERSION để log và benchmark tách được từng phiên bản.
 */
object Prompts {
    const val FOOD_VERSION = "food-v1"

    val FOOD = """
        Analyze the main food dish in the image.
        Identify:
        - the most likely dish, as a short common English name;
        - up to 3 plausible alternatives only if you are uncertain;
        - visible ingredients only;
        - the estimated portion category for one serving: small, medium or large;
        - whether the user should confirm the result.
        If the image is not food, set isFood to false and dishName to UNKNOWN.
        If you cannot identify the dish, set dishName to UNKNOWN and needsConfirmation to true.
        If the photo is blurry, dark or shows several dishes, set needsConfirmation to true.
        Do not invent hidden ingredients. Do not estimate calories or nutrition.
        Return the provided structured schema only.
    """.trimIndent()
}
