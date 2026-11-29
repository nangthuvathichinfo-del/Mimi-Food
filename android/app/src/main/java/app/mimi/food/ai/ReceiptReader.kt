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
 * Bước đọc ảnh của Mimi Scan Receipt trên Android, cùng cách với quét món (HybridFoodEngine):
 * Firebase AI Logic chế độ PREFER_ON_DEVICE → Gemini Nano trên AICore; Nano không chạy được thì SDK tự chuyển
 * Gemini Cloud. Nano chạy nhưng đọc ra kết quả không dùng được (thiếu dòng, tiền lạ, JSON cắt ngang) thì hỏi
 * lại Cloud. Nguồn chạy lấy từ response.inferenceSource.
 */
@OptIn(PublicPreviewAPI::class)
class ReceiptReader(private val isOnline: () -> Boolean) {
    private val models = mutableMapOf<AiMode, GenerativeModel>()

    private fun model(mode: AiMode): GenerativeModel = synchronized(models) {
        models.getOrPut(mode) {
            Firebase.ai(backend = cloudBackend()).generativeModel(
                modelName = BuildConfig.CLOUD_MODEL,
                // Bill dài: giống web, 8.192 token đủ khoảng 80 dòng mỗi ảnh, vẫn có trần để chặn chi phí.
                generationConfig = generationConfig {
                    temperature = 0f
                    maxOutputTokens = CLOUD_MAX_OUTPUT_TOKENS
                },
                onDeviceConfig = OnDeviceConfig(mode = mode.toSdk(), maxOutputTokens = ON_DEVICE_MAX_OUTPUT_TOKENS),
            )
        }
    }

    data class PageRead(val page: TextPage, val source: InferenceSourceLabel, val attempts: List<Attempt>)

    private suspend fun once(bitmap: Bitmap, mode: AiMode, purpose: String): Pair<Attempt, TextPage?> {
        val online = isOnline()
        val t0 = SystemClock.elapsedRealtime()
        return try {
            // Nano chỉ nhận một lượt hỏi, nên lời nhắn hệ thống ghép luôn vào prompt.
            val prompt = content {
                image(bitmap)
                text(ReceiptText.SYSTEM + "\n" + ReceiptText.PROMPT)
            }
            val response = withTimeout(PAGE_TIMEOUT_MS) { model(mode).generateObject(ReceiptRead.firebaseAISchema(), prompt) }
            val source = HybridFoodEngine.sourceOf(response.response.inferenceSource)
            val ms = SystemClock.elapsedRealtime() - t0
            try {
                val page = ReceiptText.parse(response.getObject() ?: error("no structured receipt"))
                Attempt(mode, source, ms, online, null, purpose = purpose) to page
            } catch (e: Exception) {
                Attempt(mode, source, ms, online, null, error = "unusable: ${e.message}".take(400), purpose = purpose) to null
            }
        } catch (e: Exception) {
            Attempt(mode, InferenceSourceLabel.UNKNOWN, SystemClock.elapsedRealtime() - t0, online, null,
                error = "${e.javaClass.simpleName}: ${e.message ?: "no message"}".take(400), purpose = purpose) to null
        }
    }

    /** Đọc một ảnh bill. Lỗi cả hai lần thì ném ra để web gửi ảnh lên server như cũ. */
    suspend fun read(bitmap: Bitmap, mode: AiMode): PageRead {
        val attempts = mutableListOf<Attempt>()
        val (first, page) = once(bitmap, mode, "receipt").also { attempts.add(it.first) }
        if (page != null) return PageRead(page, first.source, attempts)
        // Nano lỗi hoặc đọc ra kết quả không dùng được: hỏi Cloud (luật quét ảnh: Nano trước, không được thì Cloud).
        if (mode == AiMode.ONLY_IN_CLOUD || first.source == InferenceSourceLabel.IN_CLOUD || !isOnline()) {
            throw AnalysisFailed(first.error ?: "Receipt read failed", attempts)
        }
        val (cloud, cloudPage) = once(bitmap, AiMode.ONLY_IN_CLOUD, "receipt-cloud-fallback").also { attempts.add(it.first) }
        if (cloudPage != null) return PageRead(cloudPage, cloud.source, attempts)
        throw AnalysisFailed(cloud.error ?: first.error ?: "Receipt read failed", attempts)
    }

    companion object {
        /** Giống PAGE_TIMEOUT_MS bên web: Nano trên máy yếu đọc bill khá lâu. */
        const val PAGE_TIMEOUT_MS = 75_000L
        const val CLOUD_MAX_OUTPUT_TOKENS = 8192
        /** Bill dài cần nhiều chữ hơn ảnh món; bill quá dài cho Nano thì JSON bị cắt, app tự hỏi Cloud. */
        const val ON_DEVICE_MAX_OUTPUT_TOKENS = 1024
    }
}
