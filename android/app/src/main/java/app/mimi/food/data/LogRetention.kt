package app.mimi.food.data

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.time.Duration
import java.time.Instant

/**
 * Giữ nhật ký hybrid tối đa 30 ngày.
 *
 * Log có lỗi, độ trễ và nguồn suy luận của từng lần gọi Gemini Cloud. Theo Google Cloud Service
 * Specific Terms Section 17 (hiệu lực 01/01/2027), "mẫu lỗi rút ra từ các lần gọi" API Google là
 * Google Technical Information và không được lưu quá 30 ngày. Dòng không đọc được thời điểm thì
 * cũng bỏ, vì không chứng minh được nó còn trong hạn.
 */
object LogRetention {
    val MAX_AGE: Duration = Duration.ofDays(30)
    private val json = Json { ignoreUnknownKeys = true }

    /** Trả về các dòng còn trong hạn, giữ nguyên thứ tự. */
    fun keep(lines: List<String>, now: Instant, maxAge: Duration = MAX_AGE): List<String> {
        val cutoff = now.minus(maxAge)
        return lines.filter { line ->
            if (line.isBlank()) return@filter false
            val ts = runCatching {
                val o = json.parseToJsonElement(line) as JsonObject
                Instant.parse(o.getValue("timestamp").jsonPrimitive.content)
            }.getOrNull() ?: return@filter false
            !ts.isBefore(cutoff)
        }
    }
}
