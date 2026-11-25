package app.mimi.food.data

import android.content.Context
import android.util.Log
import app.mimi.food.ai.AnalysisOutcome
import app.mimi.food.ai.Attempt
import app.mimi.food.ai.FoodResult
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.put
import java.io.File
import java.time.Instant

/**
 * Nhật ký JSONL trên máy (filesDir/mimi-events.jsonl) + Logcat tag "MimiHybrid".
 * Dùng làm bằng chứng Hybrid AI (Stage 11), benchmark (Stage 12) và lưu correction (Stage 9).
 * Correction chỉ để đánh giá, không dùng để training (roadmap mục 13).
 * Chỉ giữ 30 ngày gần nhất (LogRetention): dọn khi mở log lần đầu trong phiên và khi đọc/xuất.
 */
class EventLog(private val ctx: Context) {
    private val file get() = File(ctx.filesDir, "mimi-events.jsonl")
    private val json = Json { encodeDefaults = true }

    private fun write(o: JsonObject) {
        val line = o.toString()
        Log.i("MimiHybrid", line)
        pruneOncePerProcess()
        synchronized(LOCK) { runCatching { file.appendText(line + "\n") } }
    }

    /** Xóa các dòng cũ hơn 30 ngày. Chỉ ghi lại file khi thật sự có dòng bị bỏ. */
    fun prune(now: Instant = Instant.now()) {
        synchronized(LOCK) {
            runCatching {
                if (!file.exists()) return@runCatching
                val lines = file.readLines()
                val kept = LogRetention.keep(lines, now)
                if (kept.size == lines.size) return@runCatching
                val tmp = File(ctx.filesDir, "mimi-events.jsonl.tmp")
                tmp.writeText(if (kept.isEmpty()) "" else kept.joinToString("\n", postfix = "\n"))
                if (!tmp.renameTo(file)) { file.writeText(tmp.readText()); tmp.delete() }
            }
        }
    }

    private fun pruneOncePerProcess() {
        if (prunedThisProcess) return
        prunedThisProcess = true
        prune()
    }

    fun attempt(scanId: String, a: Attempt, promptVersion: String) = write(buildJsonObject {
        put("type", "inference")
        put("scanId", scanId)
        put("timestamp", Instant.now().toString())
        put("purpose", a.purpose)
        put("mode", a.mode.name)
        put("inferenceSource", a.source.name)
        put("latencyMs", a.latencyMs)
        put("network", if (a.online) "online" else "offline")
        put("promptVersion", promptVersion)
        put("device", Device.model)
        a.result?.let { put("result", json.encodeToJsonElement(it)) }
        a.error?.let { put("error", it) }
    })

    fun outcome(o: AnalysisOutcome) {
        o.attempts.forEach { attempt(o.scanId, it, o.promptVersion) }
    }

    fun correction(scanId: String, prediction: FoodResult, correctedDish: String?, source: String, promptVersion: String) =
        write(buildJsonObject {
            put("type", "correction")
            put("scanId", scanId)
            put("timestamp", Instant.now().toString())
            put("prediction", json.encodeToJsonElement(prediction))
            put("accepted", correctedDish == null)
            correctedDish?.let { put("correction", it) }
            put("inferenceSource", source)
            put("promptVersion", promptVersion)
        })

    /** Trang ngoài origin của Mimi gọi cầu nối AI: không chạy, chỉ ghi origin (không ghi URL đầy đủ hay payload). */
    fun blocked(task: String, origin: String?) = write(buildJsonObject {
        put("type", "bridge_blocked")
        put("timestamp", Instant.now().toString())
        put("task", task.take(40))
        put("origin", origin ?: "unknown")
    })

    /** Chọn/chụp ảnh cho trang web: chỉ ghi kết quả (ok/cancel/error), không ghi đường dẫn ảnh. */
    fun picker(kind: String, result: String) = write(buildJsonObject {
        put("type", "file_picker")
        put("timestamp", Instant.now().toString())
        put("kind", kind.take(20))
        put("result", result.take(200))
    })

    fun readAll(): String {
        prune()
        return runCatching { file.readText() }.getOrDefault("")
    }
    fun clear() { runCatching { file.delete() } }

    private companion object {
        @Volatile var prunedThisProcess = false
        val LOCK = Any()
    }
}
