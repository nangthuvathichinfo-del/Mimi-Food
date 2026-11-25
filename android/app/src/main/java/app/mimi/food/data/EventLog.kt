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
 */
class EventLog(private val ctx: Context) {
    private val file get() = File(ctx.filesDir, "mimi-events.jsonl")
    private val json = Json { encodeDefaults = true }

    private fun write(o: JsonObject) {
        val line = o.toString()
        Log.i("MimiHybrid", line)
        runCatching { file.appendText(line + "\n") }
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

    fun readAll(): String = runCatching { file.readText() }.getOrDefault("")
    fun clear() { runCatching { file.delete() } }
}
