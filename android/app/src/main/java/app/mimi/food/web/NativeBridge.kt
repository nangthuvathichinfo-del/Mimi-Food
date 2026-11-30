package app.mimi.food.web

import android.app.Activity
import android.content.Context
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebView
import app.mimi.food.BuildConfig
import app.mimi.food.ai.AiMode
import app.mimi.food.ai.AiSettings
import app.mimi.food.ai.AnalysisFailed
import app.mimi.food.ai.DishPick
import app.mimi.food.ai.Attempt
import app.mimi.food.ai.HybridFoodEngine
import app.mimi.food.ai.OnDeviceModel
import app.mimi.food.ai.Prompts
import app.mimi.food.ai.ReceiptBridgeResult
import app.mimi.food.ai.ReceiptReader
import app.mimi.food.ai.ReceiptText
import app.mimi.food.ai.WebContract
import app.mimi.food.data.Device
import app.mimi.food.data.EventLog
import app.mimi.food.data.Images
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.json.JSONObject
import java.time.Instant

/**
 * The window.mimiNativeAI bridge that Mimi web already expects (frontend/src/food/ai/nativeEngine.ts):
 *   window.mimiNativeAI.run(task, payloadJson): Promise<string StepResult JSON>
 * The web calls through a JS shim (SHIM) → MimiAndroid.run(id, task, payload) → coroutine → __mimiNativeResolve(id, ok, json).
 *
 * Tasks: "image-analysis" (image → FoodResult → MealAnalysis), "ingredient-normalization" (text),
 * "dish-pick" (text: pick a dish name from the list the web sends, see frontend/src/food/dishPick.ts),
 * "receipt-read" (one receipt photo → text lines for POST /receipts/read-text, see frontend/src/hybrid/receiptNano.ts).
 * Where it ran (execution local/cloud) comes from Firebase AI Logic's response.inferenceSource.
 */
class NativeBridge(private val ctx: Context, private val web: WebView, private val allowed: Set<String>) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val engine = HybridFoodEngine { Device.isOnline(ctx) }
    private val receipts = ReceiptReader { Device.isOnline(ctx) }
    private val log = EventLog(ctx)
    private val json = Json { encodeDefaults = true; explicitNulls = false }
    private val pickJson = Json { ignoreUnknownKeys = true }

    @JavascriptInterface
    fun run(id: String, task: String, payload: String) {
        scope.launch {
            // Second guard after shouldOverrideUrlLoading: the current page must belong to Mimi.
            val url = withContext(Dispatchers.Main) { web.url }
            if (!Origins.isAllowed(url, allowed)) {
                log.blocked(task, Origins.of(url))
                return@launch
            }
            val (ok, out) = try {
                true to when (task) {
                    "image-analysis" -> analyze(payload)
                    "ingredient-normalization" -> normalize(payload)
                    "dish-pick" -> pickDish(payload)
                    "receipt-read" -> readReceipt(payload)
                    else -> error("Unknown task: $task")
                }
            } catch (e: Exception) {
                false to (e.message ?: e.javaClass.simpleName)
            }
            withContext(Dispatchers.Main) {
                web.evaluateJavascript("window.__mimiNativeResolve(${JSONObject.quote(id)}, $ok, ${JSONObject.quote(out)})", null)
            }
        }
    }

    /** Native Google sign-in (Credential Manager) → Google ID token for the web. Mimi pages only. */
    @JavascriptInterface
    fun googleSignIn(id: String) {
        scope.launch {
            val (ok, out) = withContext(Dispatchers.Main) {
                if (!Origins.isAllowed(web.url, allowed)) return@withContext false to "blocked"
                val activity = ctx as? Activity ?: return@withContext false to "No activity"
                try {
                    true to NativeAuth.googleIdToken(activity)
                } catch (e: NativeAuth.Cancelled) {
                    false to NativeAuth.CANCELLED
                } catch (e: Exception) {
                    false to (e.message ?: e.javaClass.simpleName)
                }
            }
            withContext(Dispatchers.Main) {
                web.evaluateJavascript("window.__mimiNativeResolve(${JSONObject.quote(id)}, $ok, ${JSONObject.quote(out)})", null)
            }
        }
    }

    /** Gemini Nano status for the Scan Food screen (AVAILABLE / DOWNLOADABLE / DOWNLOADING / UNAVAILABLE). */
    @JavascriptInterface
    fun nanoStatus(id: String) {
        scope.launch {
            val ok = withContext(Dispatchers.Main) { Origins.isAllowed(web.url, allowed) }
            val out = if (ok) OnDeviceModel.status() else "blocked"
            resolve(id, ok, out)
        }
    }

    /** The user tapped "Download" on Scan Food: download Gemini Nano, report progress via window.__mimiNanoProgress(pct). */
    @JavascriptInterface
    fun nanoDownload(id: String) {
        scope.launch {
            val ok = withContext(Dispatchers.Main) { Origins.isAllowed(web.url, allowed) }
            if (!ok) return@launch resolve(id, false, "blocked")
            val out = OnDeviceModel.downloadWithPercent { pct ->
                scope.launch(Dispatchers.Main) { web.evaluateJavascript("window.__mimiNanoProgress && window.__mimiNanoProgress($pct)", null) }
            }
            resolve(id, out == "AVAILABLE", out)
        }
    }

    private suspend fun resolve(id: String, ok: Boolean, out: String) = withContext(Dispatchers.Main) {
        web.evaluateJavascript("window.__mimiNativeResolve(${JSONObject.quote(id)}, $ok, ${JSONObject.quote(out)})", null)
    }

    @JavascriptInterface
    fun info(): String = JSONObject()
        .put("platform", "android")
        .put("mode", AiSettings.mode.name)
        .put("device", Device.model)
        .put("app", BuildConfig.VERSION_NAME)
        .toString()

    private fun step(task: String, a: Attempt, extra: String = "") = WebContract.Step(
        task = task,
        provider = "Firebase AI Logic · Android" + extra,
        model = WebContract.model(a.source, a.mode, BuildConfig.CLOUD_MODEL),
        execution = WebContract.execution(a.source),
        durationMs = a.latencyMs,
        status = if (a.error == null) "ok" else "error",
        error = a.error,
        at = Instant.now().toString(),
    )

    private suspend fun analyze(payload: String): String {
        val obj = Json.parseToJsonElement(payload).jsonObject
        val data = obj["data"]?.jsonPrimitive?.content ?: error("No image data")
        // S04 "Check again with Cloud": the user asks the Cloud to re-analyze this photo.
        val cloud = obj["cloud"]?.jsonPrimitive?.content == "true"
        val bytes = Base64.decode(data, Base64.DEFAULT)
        val bitmap = Images.fromBytes(bytes) ?: error("This file is not a supported image.")
        val outcome = try {
            if (cloud) engine.analyze(bitmap, AiMode.ONLY_IN_CLOUD, false)
            else engine.analyze(bitmap, AiSettings.mode, AiSettings.qualityFallback)
        } catch (e: AnalysisFailed) {
            e.attempts.forEach { log.attempt("failed", it, Prompts.FOOD_VERSION) }
            throw e
        }
        log.outcome(outcome)
        // The call that produced the final result (Cloud if quality fallback succeeded, otherwise the main call).
        val final = outcome.attempts.last { it.result != null && it.result == outcome.final }
        val meal = WebContract.toMealAnalysis(outcome.final) ?: error(WebContract.failureMessage(outcome.final))
        val extra = outcome.qualityFallbackReason?.let { " (on-device unsure: $it → Cloud)" } ?: ""
        // The other calls (e.g. Nano unsure, or Cloud failing during fallback) so S05 shows all of them.
        val earlier = outcome.attempts.filter { it !== final }.map { step("image-analysis", it, " · ${it.purpose}") }
        return json.encodeToString(
            WebContract.StepResult.serializer(WebContract.MealAnalysis.serializer()),
            WebContract.StepResult(meal, step("image-analysis", final, extra), earlier.ifEmpty { null }),
        )
    }

    private suspend fun normalize(payload: String): String {
        val names = Json.parseToJsonElement(payload).jsonObject["names"]?.jsonArray?.map { it.jsonPrimitive.content }
            ?: error("No names")
        val (attempt, items) = engine.normalize(names, AiSettings.mode)
        log.attempt("normalize", attempt, Prompts.NORMALIZE_VERSION)
        if (items == null) error(attempt.error ?: "Normalization failed")
        val value = items.map { WebContract.Normalized(it.searchName.trim().take(80), it.preparationState.name) }
        return json.encodeToString(
            WebContract.StepResult.serializer(kotlinx.serialization.builtins.ListSerializer(WebContract.Normalized.serializer())),
            WebContract.StepResult(value, step("ingredient-normalization", attempt)),
        )
    }

    /** Pick 1 dish from the web's ingredient-filtered list (text only). Returns the index, 0 = keep the AI name. */
    private suspend fun pickDish(payload: String): String {
        val input = pickJson.decodeFromString(DishPick.Input.serializer(), payload)
        require(input.candidates.isNotEmpty()) { "No candidates" }
        val (attempt, choice) = engine.pickDish(input, AiSettings.mode)
        log.attempt("dish-pick", attempt, DishPick.VERSION)
        if (choice == null) error(attempt.error ?: "Dish pick failed")
        return json.encodeToString(
            WebContract.StepResult.serializer(Int.serializer()),
            WebContract.StepResult(choice, step("dish-pick", attempt)),
        )
    }

    /** One receipt photo → one text page. On error the web uploads the photo for server reading as before. */
    private suspend fun readReceipt(payload: String): String {
        val data = Json.parseToJsonElement(payload).jsonObject["data"]?.jsonPrimitive?.content ?: error("No image data")
        // Limit before decoding: images from the web are already downscaled to 1536 px (a few hundred KB).
        if (data.length > MAX_RECEIPT_BASE64) error("Image too large")
        val bitmap = Images.fromBytes(Base64.decode(data, Base64.DEFAULT), Images.RECEIPT_MAX_SIDE)
            ?: error("This file is not a supported image.")
        val scanId = java.util.UUID.randomUUID().toString()
        val read = try {
            receipts.read(bitmap, AiSettings.mode)
        } catch (e: AnalysisFailed) {
            e.attempts.forEach { log.attempt(scanId, it, ReceiptText.PROMPT_VERSION) }
            throw e
        } finally {
            bitmap.recycle()
        }
        read.attempts.forEach { log.attempt(scanId, it, ReceiptText.PROMPT_VERSION) }
        return json.encodeToString(ReceiptBridgeResult.serializer(), ReceiptBridgeResult(read.page, read.source.name, read.cut))
    }

    companion object {
        private const val MAX_RECEIPT_BASE64 = 8 * 1024 * 1024

        /** Installed before the page runs; not installed if MimiAndroid is missing (regular browser). */
        const val SHIM = """
(function(){
  if (window.mimiNativeAI || !window.MimiAndroid) return;
  var pending = {}, seq = 0;
  function call(send){
    return new Promise(function(resolve, reject){
      var id = String(++seq); pending[id] = {resolve: resolve, reject: reject}; send(id);
    });
  }
  window.__mimiNativeResolve = function(id, ok, s){
    var p = pending[id]; if (!p) return; delete pending[id];
    if (ok) p.resolve(s); else p.reject(new Error(s));
  };
  window.mimiNativeAI = {
    run: function(task, payload){
      return new Promise(function(resolve, reject){
        var id = String(++seq); pending[id] = {resolve: resolve, reject: reject};
        window.MimiAndroid.run(id, task, payload);
      });
    },
    info: function(){ return JSON.parse(window.MimiAndroid.info()); },
    nanoStatus: function(){ return call(function(id){ window.MimiAndroid.nanoStatus(id); }); },
    nanoDownload: function(onProgress){
      window.__mimiNanoProgress = onProgress || null;
      return call(function(id){ window.MimiAndroid.nanoDownload(id); });
    }
  };
  window.mimiNativeAuth = {
    googleIdToken: function(){
      return new Promise(function(resolve, reject){
        var id = String(++seq); pending[id] = {resolve: resolve, reject: reject};
        window.MimiAndroid.googleSignIn(id);
      });
    }
  };
})();
"""
    }
}
