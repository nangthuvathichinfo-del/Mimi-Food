package app.mimi.food.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.graphics.Bitmap
import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.FileProvider
import app.mimi.food.BuildConfig
import app.mimi.food.ai.AiMode
import app.mimi.food.ai.Attempt
import app.mimi.food.ai.InferenceSourceLabel
import app.mimi.food.ai.Prompts
import app.mimi.food.data.Device
import java.io.File

private val Mint = Color(0xFF1F8A70)
private val Cloud = Color(0xFF3867D6)

@Composable
fun MimiRoot(vm: MimiViewModel) {
    MaterialTheme(colorScheme = lightColorScheme(primary = Mint)) {
        Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
            val s = vm.screen
            if (s !is Screen.Home) BackHandler { vm.home() }
            Box(Modifier.fillMaxSize().safeDrawingPadding()) {
                when (s) {
                    Screen.Home -> HomeScreen(vm)
                    is Screen.Preview -> PreviewScreen(vm, s.bitmap)
                    is Screen.Analyzing -> AnalyzingScreen(vm, s.bitmap)
                    is Screen.Result -> ResultScreen(vm, s)
                    is Screen.Failure -> FailureScreen(vm, s)
                    Screen.Diagnostics -> DiagnosticsScreen(vm)
                }
            }
        }
    }
}

@Composable
private fun Page(content: @Composable ColumnScope.() -> Unit) {
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
        content = content,
    )
}

/** Camera (TakePicture vào cache) và Gallery (Photo Picker, không cần quyền đọc bộ nhớ). */
@Composable
private fun rememberImagePickers(onImage: (Uri) -> Unit): Pair<() -> Unit, () -> Unit> {
    val ctx = LocalContext.current
    var pending by remember { mutableStateOf<Uri?>(null) }
    val camera = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok ->
        pending?.takeIf { ok }?.let(onImage)
    }
    val gallery = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        uri?.let(onImage)
    }
    val openCamera = {
        val dir = File(ctx.cacheDir, "captures").apply { mkdirs() }
        val f = File(dir, "meal-${System.currentTimeMillis()}.jpg")
        val uri = FileProvider.getUriForFile(ctx, "${ctx.packageName}.files", f)
        pending = uri
        camera.launch(uri)
    }
    val openGallery = { gallery.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }
    return openCamera to openGallery
}

@Composable
private fun HomeScreen(vm: MimiViewModel) {
    val (camera, gallery) = rememberImagePickers(vm::onImage)
    Page {
        Text("Mimi Food", fontSize = 32.sp, fontWeight = FontWeight.Bold, color = Mint)
        Text("Hybrid AI meal scanner · Gemini Nano on-device, Gemini Cloud when needed", color = Color.Gray)
        Spacer(Modifier.height(8.dp))
        Card(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Scan Your Meal", fontWeight = FontWeight.SemiBold, fontSize = 20.sp)
                Text("Take or pick a photo of your meal. Mimi identifies the dish, and nutrition comes from USDA data.")
                Button(onClick = camera, Modifier.fillMaxWidth()) { Text("📷  Take photo") }
                OutlinedButton(onClick = gallery, Modifier.fillMaxWidth()) { Text("🖼  Choose from gallery") }
            }
        }
        Card(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp)) {
                Text("What Should I Eat Today?", fontWeight = FontWeight.SemiBold, fontSize = 18.sp)
                Text("Coming soon", color = Color.Gray)
            }
        }
        ModeChip(vm.mode)
        TextButton(onClick = { vm.go(Screen.Diagnostics) }) { Text("Developer panel · AI diagnostics") }
    }
}

@Composable
private fun ModeChip(mode: AiMode) {
    Text("AI mode: ${mode.label}", fontSize = 13.sp, color = Color.Gray)
}

@Composable
private fun Photo(bitmap: Bitmap) {
    Image(
        bitmap.asImageBitmap(), contentDescription = "Meal photo",
        Modifier.fillMaxWidth().aspectRatio(4f / 3f).clip(RoundedCornerShape(16.dp)),
        contentScale = ContentScale.Crop,
    )
}

@Composable
private fun PreviewScreen(vm: MimiViewModel, bitmap: Bitmap) {
    Page {
        Text("Preview", fontSize = 24.sp, fontWeight = FontWeight.Bold)
        Photo(bitmap)
        ModeChip(vm.mode)
        Button(onClick = { vm.analyze(bitmap) }, Modifier.fillMaxWidth()) { Text("Analyze meal") }
        OutlinedButton(onClick = vm::home, Modifier.fillMaxWidth()) { Text("Retake") }
    }
}

@Composable
private fun AnalyzingScreen(vm: MimiViewModel, bitmap: Bitmap) {
    Page {
        Photo(bitmap)
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            CircularProgressIndicator(Modifier.size(28.dp))
            Text("Analyzing with ${vm.mode.label.lowercase()}…")
        }
        Text("Network: ${if (Device.isOnline(LocalContext.current)) "online" else "offline"}", color = Color.Gray)
    }
}

@Composable
fun SourceBadge(source: InferenceSourceLabel) {
    val bg = when (source) {
        InferenceSourceLabel.ON_DEVICE -> Mint
        InferenceSourceLabel.IN_CLOUD -> Cloud
        InferenceSourceLabel.UNKNOWN -> Color.Gray
    }
    Text(
        source.badge, color = Color.White, fontWeight = FontWeight.SemiBold,
        modifier = Modifier.clip(RoundedCornerShape(50)).background(bg).padding(horizontal = 14.dp, vertical = 6.dp),
    )
}

@Composable
private fun ResultScreen(vm: MimiViewModel, s: Screen.Result) {
    val r = s.outcome.final
    var editing by remember { mutableStateOf(false) }
    Page {
        Photo(s.bitmap)
        SourceBadge(s.outcome.finalSource)
        if (s.outcome.qualityFallbackReason != null) {
            Text("On-device result was uncertain (${s.outcome.qualityFallbackReason}), so Mimi asked Cloud AI.", fontSize = 13.sp, color = Cloud)
        }
        Text("Mimi detected:", color = Color.Gray)
        Text(s.confirmedDish ?: r.dishName, fontSize = 26.sp, fontWeight = FontWeight.Bold)
        if (r.needsConfirmation && s.confirmedDish == null) Text("Please confirm this result.", color = Color(0xFFB7791F))
        if (r.alternatives.isNotEmpty()) Text("Could also be: " + r.alternatives.joinToString(", "))
        if (r.visibleIngredients.isNotEmpty()) Text("Visible ingredients: " + r.visibleIngredients.joinToString(", "))
        Text("Estimated portion: ${r.portionSize.name}")

        Card(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("Estimated Nutrition", fontWeight = FontWeight.SemiBold)
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    listOf("Calories", "Protein", "Carbs", "Fat").forEach {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Text("—", fontSize = 20.sp, fontWeight = FontWeight.Bold)
                            Text(it, fontSize = 12.sp, color = Color.Gray)
                        }
                    }
                }
                Text("USDA FoodData Central lookup is connected in the next build.", fontSize = 12.sp, color = Color.Gray)
            }
        }

        if (s.confirmedDish == null) {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Button(onClick = { vm.confirm(s, null) }, Modifier.weight(1f)) { Text("✓ Correct") }
                OutlinedButton(onClick = { editing = true }, Modifier.weight(1f)) { Text("Edit") }
            }
        } else {
            Text("Saved. Thanks for confirming!", color = Mint)
        }
        AttemptsCard(s.outcome.attempts, s.outcome.promptVersion)
        OutlinedButton(onClick = vm::home, Modifier.fillMaxWidth()) { Text("Scan another meal") }
    }
    if (editing) EditDialog(r.alternatives, onDismiss = { editing = false }) { name ->
        editing = false
        vm.confirm(s, name)
    }
}

@Composable
private fun EditDialog(alternatives: List<String>, onDismiss: () -> Unit, onSave: (String) -> Unit) {
    var text by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("What is this meal?") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                alternatives.forEach { a -> AssistChip(onClick = { text = a }, label = { Text(a) }) }
                OutlinedTextField(text, { text = it }, label = { Text("Dish name") }, singleLine = true)
            }
        },
        confirmButton = { TextButton(onClick = { onSave(text) }, enabled = text.isNotBlank()) { Text("Save") } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

@Composable
private fun AttemptsCard(attempts: List<Attempt>, promptVersion: String) {
    Card(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("How Mimi analyzed this meal", fontWeight = FontWeight.SemiBold)
            attempts.forEach { a ->
                Text(
                    "${a.purpose}: ${a.source.badge} · ${a.mode.label} · ${a.latencyMs} ms · ${if (a.online) "online" else "offline"}" +
                        (a.error?.let { "\n  error: $it" } ?: ""),
                    fontSize = 13.sp, fontFamily = FontFamily.Monospace,
                )
            }
            Text("Prompt version: $promptVersion", fontSize = 13.sp, fontFamily = FontFamily.Monospace)
        }
    }
}

@Composable
private fun FailureScreen(vm: MimiViewModel, s: Screen.Failure) {
    val (camera, _) = rememberImagePickers(vm::onImage)
    var manual by remember { mutableStateOf(false) }
    Page {
        s.bitmap?.let { Photo(it) }
        Text("We couldn't confidently identify this meal.", fontSize = 20.sp, fontWeight = FontWeight.SemiBold)
        Text(s.message, color = Color.Gray, fontSize = 13.sp)
        Button(onClick = camera, Modifier.fillMaxWidth()) { Text("Take another photo") }
        OutlinedButton(onClick = { manual = true }, Modifier.fillMaxWidth()) { Text("Enter food manually") }
        if (s.attempts.isNotEmpty()) AttemptsCard(s.attempts, Prompts.FOOD_VERSION)
        TextButton(onClick = vm::home) { Text("Back to home") }
    }
    if (manual) EditDialog(emptyList(), onDismiss = { manual = false }) { manual = false; vm.home() }
}

@Composable
private fun DiagnosticsScreen(vm: MimiViewModel) {
    val ctx = LocalContext.current
    var token by remember { mutableStateOf(Device.appCheckDebugToken(ctx)) }
    var logText by remember { mutableStateOf(vm.log.readAll()) }
    LaunchedEffect(Unit) { vm.refreshModelStatus() }
    Page {
        Text("AI Diagnostics", fontSize = 24.sp, fontWeight = FontWeight.Bold)
        Text("AI mode", fontWeight = FontWeight.SemiBold)
        AiMode.entries.forEach { m ->
            Row(
                Modifier.fillMaxWidth().selectable(selected = vm.mode == m, onClick = { vm.mode = m }),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                RadioButton(selected = vm.mode == m, onClick = { vm.mode = m })
                Text(m.label)
            }
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            Switch(checked = vm.qualityFallback, onCheckedChange = { vm.qualityFallback = it })
            Spacer(Modifier.width(8.dp))
            Text("Quality fallback to Cloud when on-device is unsure")
        }
        HorizontalDivider()
        Mono("Gemini Nano status: ${vm.modelStatus}")
        vm.downloadProgress?.let { Mono(it) }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = vm::refreshModelStatus) { Text("Check") }
            Button(onClick = vm::downloadModel) { Text("Download Nano") }
        }
        HorizontalDivider()
        val last = vm.lastAttempt
        Mono(
            """
            Last inference: ${last?.source?.name ?: "-"}
            Mode: ${last?.mode?.name ?: vm.mode.name}
            Latency: ${last?.latencyMs?.let { "%.2fs".format(it / 1000.0) } ?: "-"}
            Network: ${if (Device.isOnline(ctx)) "Online" else "Offline"}
            Prompt version: ${Prompts.FOOD_VERSION}
            Cloud model: ${BuildConfig.CLOUD_MODEL}
            Firebase config: ${if (BuildConfig.HAS_FIREBASE_CONFIG) "mimi-food-devpost" else "placeholder (on-device only)"}
            Device: ${Device.model}
            App: ${BuildConfig.VERSION_NAME}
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
            OutlinedButton(onClick = { logText = vm.log.readAll() }) { Text("Reload") }
            Button(onClick = { copy(ctx, "Mimi log", logText) }) { Text("Copy log") }
            OutlinedButton(onClick = { vm.log.clear(); logText = "" }) { Text("Clear") }
        }
        Mono(logText.lines().takeLast(30).joinToString("\n").ifBlank { "(empty)" })
        TextButton(onClick = vm::home) { Text("Back") }
    }
}

@Composable
private fun Mono(s: String) = Text(s, fontFamily = FontFamily.Monospace, fontSize = 12.sp)

private fun copy(ctx: Context, label: String, text: String) {
    ctx.getSystemService(ClipboardManager::class.java)?.setPrimaryClip(ClipData.newPlainText(label, text))
}
