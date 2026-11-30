package app.mimi.food.ai

/**
 * Prompt v1 (roadmap mục 4): ngắn, ràng buộc, cùng một câu cho Nano và Cloud.
 * Đổi nội dung thì tăng FOOD_VERSION để log và benchmark tách được từng phiên bản.
 */
object Prompts {
    const val FOOD_VERSION = "food-v4" // 30/11 v4: cấm tên bữa chung (Breakfast, Lunch…), nhiều món riêng thì đặt theo 2–3 món chính. 23/11 v3: tên nguyên liệu cụ thể, cấm tên mơ hồ. v2: nguyên liệu nhìn thấy trước, cấm thêm nguyên liệu "thường có"

    val FOOD = """
        Look at the photo and analyze the main food dish.
        Step 1: list only the ingredients you can actually SEE in the photo, as short specific English food names a nutrition database would use (for example "rice noodles", "beef brisket", "red chili pepper", "onion", "basil"), never vague words like "noodles", "green leaves" or "vegetable".
        Do not add ingredients just because they are typical for a dish (for example sauces, spreads, pickles or meats you cannot see).
        Step 2: name the most likely dish from those visible ingredients, as a short common English name.
        Never use a meal time or a generic word as the dish name (not "Breakfast", "Lunch", "Dinner", "Snack", "Meal" or "Food").
        If the photo shows several separate foods (for example a lunchbox or a platter), name it after the 2 or 3 main foods, for example "Boiled Eggs with Grapes & Broccoli", and set needsConfirmation to true.
        Give up to 3 plausible alternatives only if you are uncertain.
        Estimate the portion category for one serving: small, medium or large.
        If the image is not food, set isFood to false and dishName to UNKNOWN.
        If you cannot identify the dish, set dishName to UNKNOWN and needsConfirmation to true.
        If the photo is blurry, dark, shows several dishes, or you are not sure of the dish, set needsConfirmation to true.
        Do not estimate calories or nutrition.
        Return the provided structured schema only.
    """.trimIndent()

    const val NORMALIZE_VERSION = "normalize-v1"

    fun normalize(names: List<String>): String =
        "Convert each ingredient into a short generic English search name for USDA FoodData Central " +
            "and say if it is raw or cooked (unknown when unsure). Return exactly one item per line, same order.\n" +
            names.mapIndexed { i, n -> "${i + 1}. ${n.take(80)}" }.joinToString("\n")
}
