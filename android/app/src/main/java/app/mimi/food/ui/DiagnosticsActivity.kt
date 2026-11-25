package app.mimi.food.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.mimi.food.BuildConfig
import app.mimi.food.ai.AiMode
import app.mimi.food.ai.AiSettings
import app.mimi.food.ai.OnDeviceModel
import app.mimi.food.ai.Prompts
import app.mimi.food.data.Device
import app.mimi.food.data.EventLog
import kotlinx.coroutines.launch

/**
 * Developer panel / AI Diagnostics (roadmap Stage 11). Mở bằng cách nhấn giữ biểu tượng app → "AI Diagnostics".
 * Chọn mode, tải Gemini Nano, xem lần suy luận gần nhất, App Check debug token, log JSONL làm bằng chứng.
 */
class DiagnosticsActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        AiSettings.load(this)
        setContent {
            MaterialTheme(colorScheme = lightColorScheme(primary = Color(0xFF2A5BD7))) {
                Surface(Modifier.fillMaxSize()) {
                    Box(Modifier.safeDrawingPadding()) { Diagnostics(onBack = ::finish) }
                }
            }
        }
    }
}

@Composable
private fun Diagnostics(onBack: () -> Unit) {
    val ctx = LocalContext.current
    val log = remember { EventLog(ctx) }
    val scope = rememberCoroutineScope()
    var mode by remember { mutableStateOf(AiSettings.mode) }
    var quality by remember { mutableStateOf(AiSettings.qualityFallback) }
    var status by remember { mutableStateOf("checking…") }
    var progress by remember { mutableStateOf<String?>(null) }
    var token by remember { mutableStateOf(Device.appCheckDebugToken(ctx)) }
    var logText by remember { mutableStateOf(log.readAll()) }
    LaunchedEffect(Unit) { status = OnDeviceModel.status() }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text("AI Diagnostics", fontSize = 24.sp, fontWeight = FontWeight.Bold)
        Text("AI mode", fontWeight = FontWeight.SemiBold)
        AiMode.entries.forEach { m ->
            Row(
                Modifier.fillMaxWidth().selectable(selected = mode == m, onClick = { mode = m; AiSettings.update(ctx, mode = m) }),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                RadioButton(selected = mode == m, onClick = { mode = m; AiSettings.update(ctx, mode = m) })
                Text(m.label)
            }
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            Switch(checked = quality, onCheckedChange = { quality = it; AiSettings.update(ctx, qualityFallback = it) })
            Spacer(Modifier.width(8.dp))
            Text("Quality fallback to Cloud when on-device is unsure")
        }
        HorizontalDivider()
        Mono("Gemini Nano status: $status")
        progress?.let { Mono(it) }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { scope.launch { status = OnDeviceModel.status() } }) { Text("Check") }
            Button(onClick = {
                scope.launch {
                    OnDeviceModel.download { progress = it }
                    status = OnDeviceModel.status()
                }
            }) { Text("Download Nano") }
        }
        HorizontalDivider()
        val last = remember(logText) { logText.lineSequence().lastOrNull { "\"type\":\"inference\"" in it } }
        Mono(
            """
            Network: ${if (Device.isOnline(ctx)) "Online" else "Offline"}
            Prompt version: ${Prompts.FOOD_VERSION}
            Cloud model: ${BuildConfig.CLOUD_MODEL}
            Cloud backend: ${BuildConfig.AI_BACKEND} (${BuildConfig.AI_LOCATION})
            Firebase config: ${if (BuildConfig.HAS_FIREBASE_CONFIG) "mimi-food-devpost" else "placeholder (on-device only)"}
            Web: ${BuildConfig.WEB_URL.ifBlank { "bundled Mimi web (sample data)" }}
            Device: ${Device.model}
            App: ${BuildConfig.VERSION_NAME}
            Last inference: ${last ?: "-"}
            """.trimIndent(),
        )
        HorizontalDivider()
        Text("App Check debug token", fontWeight = FontWeight.SemiBold)
        Mono(token ?: "Not created yet. Run one Cloud scan, then tap Refresh.")
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { token = Device.appCheckDebugToken(ctx) }) { Text("Refresh") }
            token?.let { t -> Button(onClick = { copy(ctx, "App Check debug token", t) }) { Text("Copy token") } }
        }
        HorizontalDivider()
        Text("Event log (JSONL)", fontWeight = FontWeight.SemiBold)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { logText = log.readAll() }) { Text("Reload") }
            Button(onClick = { copy(ctx, "Mimi log", logText) }) { Text("Copy log") }
            OutlinedButton(onClick = { log.clear(); logText = "" }) { Text("Clear") }
        }
        Mono(logText.lines().takeLast(30).joinToString("\n").ifBlank { "(empty)" })
        TextButton(onClick = onBack) { Text("Back to Mimi") }
    }
}

@Composable
private fun Mono(s: String) = Text(s, fontFamily = FontFamily.Monospace, fontSize = 12.sp)

private fun copy(ctx: Context, label: String, text: String) {
    ctx.getSystemService(ClipboardManager::class.java)?.setPrimaryClip(ClipData.newPlainText(label, text))
}
