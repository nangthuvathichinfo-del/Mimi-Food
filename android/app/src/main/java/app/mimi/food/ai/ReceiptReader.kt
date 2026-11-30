@file:OptIn(com.google.firebase.ai.type.PublicPreviewAPI::class)

package app.mimi.food.ai

import android.graphics.Bitmap
import android.os.SystemClock
import app.mimi.food.BuildConfig
import com.google.firebase.Firebase
import com.google.firebase.ai.GenerativeModel
import com.google.firebase.ai.OnDeviceConfig
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.PublicPreviewAPI
import com.google.firebase.ai.type.content
import com.google.firebase.ai.type.generationConfig
import kotlinx.coroutines.withTimeout

/**
 * Image-reading step of Mimi Scan Receipt on Android, same approach as food scanning (HybridFoodEngine):
 * Firebase AI Logic in PREFER_ON_DEVICE mode → Gemini Nano on AICore; if Nano cannot run, the SDK switches
 * to Gemini Cloud. If Nano runs but the reading is unusable (odd amounts, not a receipt), ask the Cloud again.
 * If Nano hits its output limit: keep the finished lines and report the receipt as cut. Source taken from response.inferenceSource.
 */
@OptIn(PublicPreviewAPI::class)
class ReceiptReader(private val isOnline: () -> Boolean) {
    private val models = mutableMapOf<AiMode, GenerativeModel>()

    private fun model(mode: AiMode): GenerativeModel = synchronized(models) {
        models.getOrPut(mode) {
            Firebase.ai(backend = cloudBackend()).generativeModel(
                modelName = BuildConfig.CLOUD_MODEL,
                // Long receipts: like the web, 8,192 tokens fit about 80 lines per image, still capped to limit cost.
                generationConfig = generationConfig {
                    temperature = 0f
                    maxOutputTokens = CLOUD_MAX_OUTPUT_TOKENS
                },
                onDeviceConfig = OnDeviceConfig(mode = mode.toSdk(), maxOutputTokens = ON_DEVICE_MAX_OUTPUT_TOKENS),
            )
        }
    }

    data class PageRead(val page: TextPage, val source: InferenceSourceLabel, val attempts: List<Attempt>, val cut: Boolean = false)

    private fun failed(mode: AiMode, source: InferenceSourceLabel, t0: Long, online: Boolean, purpose: String, e: Exception) =
        Attempt(mode, source, SystemClock.elapsedRealtime() - t0, online, null,
            error = "${e.javaClass.simpleName}: ${e.message ?: "no message"}".take(400), purpose = purpose)

    /**
     * Main pass in the selected mode (default PREFER_ON_DEVICE): returns JSON text so that if Nano hits the token limit
     * the finished lines are kept (cut). Nano accepts a single turn, so the system instruction is merged into the prompt.
     */
    private suspend fun primary(bitmap: Bitmap, mode: AiMode): Pair<Attempt, TextRead?> {
        val online = isOnline()
        val t0 = SystemClock.elapsedRealtime()
        var source = InferenceSourceLabel.UNKNOWN
        return try {
            val prompt = content {
                image(bitmap)
                text(ReceiptText.SYSTEM + "\n" + ReceiptText.TEXT_PROMPT)
            }
            val response = withTimeout(PAGE_TIMEOUT_MS) { model(mode).generateContent(prompt) }
            source = HybridFoodEngine.sourceOf(response.inferenceSource)
            // Only Nano gets cut at its 1,024-token limit; the Cloud has room, so broken JSON there is an error.
            val read = ReceiptText.parseText(response.text ?: "", allowCut = source == InferenceSourceLabel.ON_DEVICE)
            Attempt(mode, source, SystemClock.elapsedRealtime() - t0, online, null, purpose = if (read.cut) "receipt-cut" else "receipt") to read
        } catch (e: Exception) {
            failed(mode, source, t0, online, "receipt", e) to null
        }
    }

    /** Cloud fallback: structured output (@Generable), enough tokens for long receipts. */
    private suspend fun cloud(bitmap: Bitmap): Pair<Attempt, TextPage?> {
        val online = isOnline()
        val t0 = SystemClock.elapsedRealtime()
        var source = InferenceSourceLabel.UNKNOWN
        return try {
            val prompt = content {
                image(bitmap)
                text(ReceiptText.SYSTEM + "\n" + ReceiptText.PROMPT)
            }
            val response = withTimeout(PAGE_TIMEOUT_MS) { model(AiMode.ONLY_IN_CLOUD).generateObject(ReceiptRead.firebaseAISchema(), prompt) }
            source = HybridFoodEngine.sourceOf(response.response.inferenceSource)
            val page = ReceiptText.parse(response.getObject() ?: error("no structured receipt"))
            Attempt(AiMode.ONLY_IN_CLOUD, source, SystemClock.elapsedRealtime() - t0, online, null, purpose = "receipt-cloud-fallback") to page
        } catch (e: Exception) {
            failed(AiMode.ONLY_IN_CLOUD, source, t0, online, "receipt-cloud-fallback", e) to null
        }
    }

    /**
     * Read one receipt photo. If Nano reads it (even cut at the token limit), use it and do not send to the Cloud.
     * If Nano fails or the result is unusable, ask the Cloud. If both fail, throw so the web uploads the photo to the server as before.
     */
    suspend fun read(bitmap: Bitmap, mode: AiMode): PageRead {
        val attempts = mutableListOf<Attempt>()
        val (first, read) = primary(bitmap, mode).also { attempts.add(it.first) }
        if (read != null) return PageRead(read.page, first.source, attempts, read.cut)
        if (mode == AiMode.ONLY_IN_CLOUD || first.source == InferenceSourceLabel.IN_CLOUD || !isOnline()) {
            throw AnalysisFailed(first.error ?: "Receipt read failed", attempts)
        }
        val (c, page) = cloud(bitmap).also { attempts.add(it.first) }
        if (page != null) return PageRead(page, c.source, attempts)
        throw AnalysisFailed(c.error ?: first.error ?: "Receipt read failed", attempts)
    }

    companion object {
        /** Same as PAGE_TIMEOUT_MS on the web: Nano on a weak device reads receipts slowly. */
        const val PAGE_TIMEOUT_MS = 75_000L
        const val CLOUD_MAX_OUTPUT_TOKENS = 8192
        /** About 20 to 30 receipt lines. Longer receipts: keep the lines read and report the receipt as cut (not sent to the Cloud). */
        const val ON_DEVICE_MAX_OUTPUT_TOKENS = 1024
    }
}
