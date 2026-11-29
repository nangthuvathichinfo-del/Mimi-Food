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
 * Gemini Cloud. Nano chạy nhưng đọc ra kết quả không dùng được (tiền lạ, không phải bill) thì hỏi lại Cloud.
 * Nano chạm giới hạn chữ trả về: giữ các dòng đã đọc xong và báo bill bị cắt. Nguồn chạy lấy từ response.inferenceSource.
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

    data class PageRead(val page: TextPage, val source: InferenceSourceLabel, val attempts: List<Attempt>, val cut: Boolean = false)

    private fun failed(mode: AiMode, source: InferenceSourceLabel, t0: Long, online: Boolean, purpose: String, e: Exception) =
        Attempt(mode, source, SystemClock.elapsedRealtime() - t0, online, null,
            error = "${e.javaClass.simpleName}: ${e.message ?: "no message"}".take(400), purpose = purpose)

    /**
     * Lượt chính theo chế độ đã chọn (mặc định PREFER_ON_DEVICE): trả chữ JSON để nếu Nano chạm giới hạn token
     * thì vẫn giữ được các dòng đã đọc xong (cut). Nano chỉ nhận một lượt hỏi, nên lời nhắn hệ thống ghép vào prompt.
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
            // Chỉ Nano mới bị cắt vì giới hạn 1.024 token; Cloud đủ chỗ, JSON hỏng thì coi là lỗi.
            val read = ReceiptText.parseText(response.text ?: "", allowCut = source == InferenceSourceLabel.ON_DEVICE)
            Attempt(mode, source, SystemClock.elapsedRealtime() - t0, online, null, purpose = if (read.cut) "receipt-cut" else "receipt") to read
        } catch (e: Exception) {
            failed(mode, source, t0, online, "receipt", e) to null
        }
    }

    /** Cloud dự phòng: structured output (@Generable), đủ token cho bill dài. */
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
     * Đọc một ảnh bill. Nano đọc được (kể cả bị cắt ở giới hạn token) thì dùng luôn, không gửi Cloud.
     * Nano lỗi hoặc kết quả không dùng được thì hỏi Cloud. Lỗi cả hai thì ném ra để web gửi ảnh lên server như cũ.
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
        /** Giống PAGE_TIMEOUT_MS bên web: Nano trên máy yếu đọc bill khá lâu. */
        const val PAGE_TIMEOUT_MS = 75_000L
        const val CLOUD_MAX_OUTPUT_TOKENS = 8192
        /** Khoảng 20 đến 30 dòng bill. Bill dài hơn: giữ các dòng đã đọc, báo bill bị cắt (không gửi Cloud). */
        const val ON_DEVICE_MAX_OUTPUT_TOKENS = 1024
    }
}
