package app.mimi.food.ui

import android.app.Application
import android.graphics.Bitmap
import android.net.Uri
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import app.mimi.food.ai.AiMode
import app.mimi.food.ai.AnalysisFailed
import app.mimi.food.ai.AnalysisOutcome
import app.mimi.food.ai.Attempt
import app.mimi.food.ai.HybridFoodEngine
import app.mimi.food.ai.OnDeviceModel
import app.mimi.food.data.Device
import app.mimi.food.data.EventLog
import app.mimi.food.data.Images
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** UI flow v1: Home → Scan Meal (Camera/Gallery) → Preview → Analyzing → Result | Failure. */
sealed interface Screen {
    data object Home : Screen
    data class Preview(val bitmap: Bitmap) : Screen
    data class Analyzing(val bitmap: Bitmap) : Screen
    data class Result(val bitmap: Bitmap, val outcome: AnalysisOutcome, val confirmedDish: String? = null) : Screen
    data class Failure(val bitmap: Bitmap?, val message: String, val attempts: List<Attempt>) : Screen
    data object Diagnostics : Screen
}

class MimiViewModel(app: Application) : AndroidViewModel(app) {
    private val ctx get() = getApplication<Application>()
    val log = EventLog(app)
    private val engine = HybridFoodEngine { Device.isOnline(ctx) }

    var screen by mutableStateOf<Screen>(Screen.Home); private set
    var mode by mutableStateOf(AiMode.PREFER_ON_DEVICE)
    var qualityFallback by mutableStateOf(true)
    var lastAttempt by mutableStateOf<Attempt?>(null); private set
    var modelStatus by mutableStateOf("not checked"); private set
    var downloadProgress by mutableStateOf<String?>(null); private set

    fun go(s: Screen) { screen = s }
    fun home() { screen = Screen.Home }

    fun onImage(uri: Uri) {
        viewModelScope.launch {
            try {
                val bmp = withContext(Dispatchers.IO) { Images.load(ctx, uri) }
                screen = Screen.Preview(bmp)
            } catch (e: Exception) {
                screen = Screen.Failure(null, e.message ?: "Could not open this image.", emptyList())
            }
        }
    }

    fun analyze(bitmap: Bitmap) {
        screen = Screen.Analyzing(bitmap)
        viewModelScope.launch {
            try {
                val o = engine.analyze(bitmap, mode, qualityFallback)
                log.outcome(o)
                lastAttempt = o.attempts.last()
                screen = if (!o.final.isFood) {
                    Screen.Failure(bitmap, "This doesn't look like a meal.", o.attempts)
                } else {
                    Screen.Result(bitmap, o)
                }
            } catch (e: AnalysisFailed) {
                e.attempts.forEach { log.attempt("failed", it, app.mimi.food.ai.Prompts.FOOD_VERSION) }
                lastAttempt = e.attempts.lastOrNull()
                screen = Screen.Failure(bitmap, friendly(e.message, mode), e.attempts)
            }
        }
    }

    /** Correct / Edit (Stage 9): chỉ ghi log để đánh giá, không training. */
    fun confirm(r: Screen.Result, correctedDish: String?) {
        val o = r.outcome
        log.correction(o.scanId, o.final, correctedDish?.trim()?.takeIf { it.isNotBlank() }, o.finalSource.name, o.promptVersion)
        screen = r.copy(confirmedDish = correctedDish?.trim()?.takeIf { it.isNotBlank() } ?: o.final.dishName)
    }

    fun refreshModelStatus() {
        viewModelScope.launch { modelStatus = OnDeviceModel.status() }
    }

    fun downloadModel() {
        viewModelScope.launch {
            OnDeviceModel.download { downloadProgress = it }
            modelStatus = OnDeviceModel.status()
        }
    }

    private fun friendly(raw: String?, mode: AiMode): String {
        val online = Device.isOnline(ctx)
        return when {
            mode == AiMode.ONLY_ON_DEVICE -> "On-device AI could not analyze this photo. Check that Gemini Nano is downloaded (Developer panel)."
            !online -> "You're offline and on-device AI isn't available for this photo."
            else -> "We couldn't analyze this photo right now."
        } + "\n\nDetails: ${raw ?: "unknown error"}"
    }
}
