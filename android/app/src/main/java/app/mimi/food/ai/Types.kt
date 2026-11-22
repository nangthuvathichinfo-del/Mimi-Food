package app.mimi.food.ai

/** Ba chế độ cho Developer Panel (Stage 11). Ánh xạ sang InferenceMode của Firebase AI Logic. */
enum class AiMode(val label: String) {
    PREFER_ON_DEVICE("Prefer on-device"),
    ONLY_ON_DEVICE("Device only"),
    ONLY_IN_CLOUD("Cloud only"),
}

/** Nơi chạy thật, đọc từ response.inferenceSource của SDK. Không bao giờ tự đoán là ON_DEVICE. */
enum class InferenceSourceLabel(val badge: String) {
    ON_DEVICE("⚡ On-device AI"),
    IN_CLOUD("☁ Cloud AI"),
    UNKNOWN("? Unknown source"),
}

/** Một lần gọi model. Đây là bản ghi diagnostics và log cho benchmark (Stage 12). */
data class Attempt(
    val mode: AiMode,
    val source: InferenceSourceLabel,
    val latencyMs: Long,
    val online: Boolean,
    val result: FoodResult?,
    val error: String? = null,
    val purpose: String = "primary", // primary | quality-fallback
)

/** Kết quả cuối cùng của một lần Scan Meal: FoodResult được dùng + mọi lần gọi đã thực hiện. */
data class AnalysisOutcome(
    val scanId: String,
    val final: FoodResult,
    val finalSource: InferenceSourceLabel,
    val attempts: List<Attempt>,
    val promptVersion: String,
    val qualityFallbackReason: QualityPolicy.Reason? = null,
)

class AnalysisFailed(message: String, val attempts: List<Attempt>) : Exception(message)
