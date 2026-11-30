package app.mimi.food.ai

/** Three modes for the Developer Panel (Stage 11). Mapped to Firebase AI Logic's InferenceMode. */
enum class AiMode(val label: String) {
    PREFER_ON_DEVICE("Prefer on-device"),
    ONLY_ON_DEVICE("Device only"),
    ONLY_IN_CLOUD("Cloud only"),
}

/** Where it really ran, read from the SDK's response.inferenceSource. Never assumed to be ON_DEVICE. */
enum class InferenceSourceLabel(val badge: String) {
    ON_DEVICE("⚡ On-device AI"),
    IN_CLOUD("☁ Cloud AI"),
    UNKNOWN("? Unknown source"),
}

/** One model call. This is the diagnostics record and the benchmark log entry (Stage 12). */
data class Attempt(
    val mode: AiMode,
    val source: InferenceSourceLabel,
    val latencyMs: Long,
    val online: Boolean,
    val result: FoodResult?,
    val error: String? = null,
    val purpose: String = "primary", // primary | quality-fallback
)

/** Final result of one Scan Meal: the FoodResult used + every call made. */
data class AnalysisOutcome(
    val scanId: String,
    val final: FoodResult,
    val finalSource: InferenceSourceLabel,
    val attempts: List<Attempt>,
    val promptVersion: String,
    val qualityFallbackReason: QualityPolicy.Reason? = null,
)

class AnalysisFailed(message: String, val attempts: List<Attempt>) : Exception(message)
