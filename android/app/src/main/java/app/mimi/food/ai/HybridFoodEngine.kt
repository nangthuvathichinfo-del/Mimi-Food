@file:OptIn(com.google.firebase.ai.type.PublicPreviewAPI::class)

package app.mimi.food.ai

import android.graphics.Bitmap
import android.os.SystemClock
import app.mimi.food.BuildConfig
import com.google.firebase.Firebase
import com.google.firebase.ai.GenerativeModel
import com.google.firebase.ai.InferenceMode
import com.google.firebase.ai.OnDeviceConfig
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.GenerativeBackend
import com.google.firebase.ai.type.PublicPreviewAPI
import com.google.firebase.ai.type.content
import com.google.firebase.ai.type.generationConfig
import kotlinx.coroutines.withTimeout
import java.util.UUID

/**
 * Mimi AI's Hybrid AI layer on Android: Firebase AI Logic orchestrates Gemini Nano (AICore, on-device)
 * and Gemini Cloud. Both return the same FoodResult (structured output via @Generable).
 *
 * - Technical fallback: done by the SDK (PREFER_ON_DEVICE → cloud when Nano cannot run).
 * - Quality fallback: done by Mimi (QualityPolicy) when Nano runs but is not confident.
 * Where it ran is always taken from response.inferenceSource.
 */
@OptIn(PublicPreviewAPI::class)
class HybridFoodEngine(
    private val isOnline: () -> Boolean,
) {
    private val models = mutableMapOf<AiMode, GenerativeModel>()

    private fun model(mode: AiMode): GenerativeModel = synchronized(models) {
        models.getOrPut(mode) {
            Firebase.ai(backend = cloudBackend()).generativeModel(
                modelName = BuildConfig.CLOUD_MODEL,
                generationConfig = generationConfig {
                    temperature = 0.2f
                    maxOutputTokens = 512
                },
                onDeviceConfig = OnDeviceConfig(mode = mode.toSdk(), maxOutputTokens = 256),
            )
        }
    }

    /** One model call, no automatic fallback. Errors are returned in Attempt.error for logging and display. */
    suspend fun analyzeOnce(bitmap: Bitmap, mode: AiMode, purpose: String = "primary"): Attempt {
        val online = isOnline()
        val t0 = SystemClock.elapsedRealtime()
        return try {
            val prompt = content {
                image(bitmap)
                text(Prompts.FOOD)
            }
            val response = withTimeout(AI_TIMEOUT_MS) { model(mode).generateObject(FoodResult.firebaseAISchema(), prompt) }
            val result = response.getObject() ?: error("Model returned no structured FoodResult")
            Attempt(
                mode = mode,
                source = sourceOf(response.response.inferenceSource),
                latencyMs = SystemClock.elapsedRealtime() - t0,
                online = online,
                result = result.sanitized(),
                purpose = purpose,
            )
        } catch (e: Exception) {
            Attempt(
                mode = mode,
                source = InferenceSourceLabel.UNKNOWN,
                latencyMs = SystemClock.elapsedRealtime() - t0,
                online = online,
                result = null,
                error = "${e.javaClass.simpleName}: ${e.message ?: "no message"}".take(400),
                purpose = purpose,
            )
        }
    }

    /** Scan Your Meal: main call in the selected mode, then Quality Fallback if needed. */
    suspend fun analyze(bitmap: Bitmap, mode: AiMode, qualityFallback: Boolean): AnalysisOutcome {
        val attempts = mutableListOf<Attempt>()
        val first = analyzeOnce(bitmap, mode).also(attempts::add)
        val firstResult = first.result
        if (firstResult == null) {
            // Without Nano the SDK already sent it to the Cloud. With Nano, if Nano cannot handle the photo: try the Cloud.
            if (!QualityPolicy.shouldRetryInCloud(mode, isOnline())) throw AnalysisFailed(first.error ?: "Analysis failed", attempts)
            val cloud = analyzeOnce(bitmap, AiMode.ONLY_IN_CLOUD, purpose = "error-fallback").also(attempts::add)
            val r = cloud.result ?: throw AnalysisFailed(cloud.error ?: first.error ?: "Analysis failed", attempts)
            return outcome(r, cloud.source, attempts, QualityPolicy.Reason.ON_DEVICE_ERROR)
        }

        if (QualityPolicy.shouldEnhanceWithCloud(firstResult, first.source, mode, isOnline(), qualityFallback)) {
            val reason = QualityPolicy.reasonToEnhance(firstResult)
            val cloud = analyzeOnce(bitmap, AiMode.ONLY_IN_CLOUD, purpose = "quality-fallback").also(attempts::add)
            val cloudResult = cloud.result
            if (cloudResult != null) {
                return outcome(cloudResult, cloud.source, attempts, reason)
            }
            // Cloud failed: keep Nano's result (if usable, S04 still asks the user to confirm).
            return outcome(firstResult, first.source, attempts, reason)
        }
        return outcome(firstResult, first.source, attempts, null)
    }

    /** Ingredient normalization text task (no quality fallback; on error the web keeps the names from the image step). */
    suspend fun normalize(names: List<String>, mode: AiMode): Pair<Attempt, List<NormalizedItem>?> {
        val online = isOnline()
        val t0 = SystemClock.elapsedRealtime()
        return try {
            val response = withTimeout(AI_TIMEOUT_MS) { model(mode).generateObject(NormalizedList.firebaseAISchema(), Prompts.normalize(names)) }
            val list = response.getObject()?.items ?: error("Model returned no structured list")
            if (list.size != names.size) error("Expected ${names.size} items, got ${list.size}")
            Attempt(mode, sourceOf(response.response.inferenceSource), SystemClock.elapsedRealtime() - t0, online, null, purpose = "normalize") to list
        } catch (e: Exception) {
            Attempt(mode, InferenceSourceLabel.UNKNOWN, SystemClock.elapsedRealtime() - t0, online, null,
                error = "${e.javaClass.simpleName}: ${e.message ?: "no message"}".take(400), purpose = "normalize") to null
        }
    }

    /**
     * Dish-name text task (DishPick). Text-step rule: Cloud when online; offline, use the
     * selected mode (Nano when available). On error the web keeps the image-step name.
     */
    suspend fun pickDish(input: DishPick.Input, mode: AiMode): Pair<Attempt, Int?> {
        val online = isOnline()
        val used = if (online) AiMode.ONLY_IN_CLOUD else mode
        val t0 = SystemClock.elapsedRealtime()
        return try {
            val response = withTimeout(PICK_TIMEOUT_MS) { model(used).generateObject(DishChoice.firebaseAISchema(), DishPick.prompt(input)) }
            val choice = response.getObject()?.choice ?: error("Model returned no choice")
            Attempt(used, sourceOf(response.response.inferenceSource), SystemClock.elapsedRealtime() - t0, online, null, purpose = "dish-pick") to
                DishPick.validChoice(choice, input.candidates.size)
        } catch (e: Exception) {
            Attempt(used, InferenceSourceLabel.UNKNOWN, SystemClock.elapsedRealtime() - t0, online, null,
                error = "${e.javaClass.simpleName}: ${e.message ?: "no message"}".take(400), purpose = "dish-pick") to null
        }
    }

    private fun outcome(r: FoodResult, s: InferenceSourceLabel, a: List<Attempt>, reason: QualityPolicy.Reason?) =
        AnalysisOutcome(UUID.randomUUID().toString(), r, s, a.toList(), Prompts.FOOD_VERSION, reason)

    companion object {
        /** Same as AI_TIMEOUT_MS on the web: after 45 seconds report an error instead of freezing the analysis screen. */
        const val AI_TIMEOUT_MS = 45_000L
        /** Same as PICK_TIMEOUT_MS on the web: dish-name picking is optional. On-device Nano gets longer. */
        const val PICK_TIMEOUT_MS = 20_000L

        fun sourceOf(sdkSource: Any?): InferenceSourceLabel = when (sdkSource?.toString()) {
            "ON_DEVICE" -> InferenceSourceLabel.ON_DEVICE
            "IN_CLOUD" -> InferenceSourceLabel.IN_CLOUD
            else -> InferenceSourceLabel.UNKNOWN
        }
    }
}

internal fun AiMode.toSdk(): InferenceMode = when (this) {
    AiMode.PREFER_ON_DEVICE -> InferenceMode.PREFER_ON_DEVICE
    AiMode.ONLY_ON_DEVICE -> InferenceMode.ONLY_ON_DEVICE
    AiMode.ONLY_IN_CLOUD -> InferenceMode.ONLY_IN_CLOUD
}

/**
 * Gemini Cloud provider, same as the web (VITE_AI_BACKEND): "vertex" (default, Vertex AI Gemini API, billed to
 * mimi-food-devpost's Google Cloud billing) or "googleai" (Gemini Developer API). On-device Nano is unchanged.
 */
internal fun cloudBackend(): GenerativeBackend =
    if (BuildConfig.AI_BACKEND == "googleai") GenerativeBackend.googleAI()
    else GenerativeBackend.agentPlatform(BuildConfig.AI_LOCATION) // vertexAI() was renamed in firebase-ai 18.0.0
