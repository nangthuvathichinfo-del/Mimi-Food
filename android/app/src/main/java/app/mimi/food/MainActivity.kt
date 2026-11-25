package app.mimi.food

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.provider.MediaStore
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import app.mimi.food.ai.AiSettings
import app.mimi.food.web.NativeBridge
import app.mimi.food.web.Origins
import java.io.File

/**
 * App Android của bản thi = vỏ chạy chính Mimi web (giao diện S01–S07 theo tài liệu bàn giao).
 * - Mặc định: bản Mimi web đóng gói trong APK (assets/mimi/index.html, dữ liệu mẫu) → chạy được offline.
 * - BuildConfig.WEB_URL khác rỗng: mở bản web đã deploy (live, USDA thật qua mimi-api).
 * AI của Scan Food chạy native qua window.mimiNativeAI (Gemini Nano + Cloud, Firebase AI Logic).
 */
class MainActivity : ComponentActivity() {
    private lateinit var web: WebView
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var cameraUri: Uri? = null
    private var pendingPermission: PermissionRequest? = null

    private val pickFile = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { res ->
        val uris = WebChromeClient.FileChooserParams.parseResult(res.resultCode, res.data)
            ?: cameraUri?.takeIf { res.resultCode == RESULT_OK }?.let { arrayOf(it) }
        fileCallback?.onReceiveValue(uris)
        fileCallback = null
        cameraUri = null
    }

    private val cameraPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        pendingPermission?.let { if (granted) it.grant(it.resources) else it.deny() }
        pendingPermission = null
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        AiSettings.load(this)
        web = WebView(this)
        setContentView(web)

        val assets = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            allowFileAccess = false
            mediaPlaybackRequiresUserGesture = false
        }
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)

        // Chỉ trang của Mimi (APK hoặc bản live MIMI_WEB_URL) được dùng cầu nối AI; xem Origins.
        val allowed = Origins.allowed(BuildConfig.WEB_URL)
        val bridge = NativeBridge(this, web, allowed)
        web.addJavascriptInterface(bridge, "MimiAndroid")
        val shimAtStart = WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)
        if (shimAtStart) WebViewCompat.addDocumentStartJavaScript(web, NativeBridge.SHIM, allowed)

        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                assets.shouldInterceptRequest(request.url)

            // Link ra ngoài (cửa hàng, Google Calendar…) mở bằng trình duyệt của máy, không chạy trong
            // WebView có cầu nối MimiAndroid.
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val url = request.url.toString()
                if (Origins.isAllowed(url, allowed)) return false
                val scheme = request.url.scheme?.lowercase()
                if (request.isForMainFrame && (scheme == "https" || scheme == "http")) {
                    runCatching { startActivity(Intent(Intent.ACTION_VIEW, request.url).addCategory(Intent.CATEGORY_BROWSABLE)) }
                }
                return true
            }

            override fun onPageFinished(view: WebView, url: String) {
                if (!shimAtStart && Origins.isAllowed(url, allowed)) view.evaluateJavascript(NativeBridge.SHIM, null)
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                val chooser = params.createIntent()
                val intent = if (params.isCaptureEnabled) cameraIntent() ?: chooser else chooser
                return try {
                    pickFile.launch(intent); true
                } catch (e: Exception) {
                    fileCallback = null; false
                }
            }

            // Scan Receipt cũ dùng getUserMedia: xin quyền CAMERA của Android rồi cấp cho trang.
            override fun onPermissionRequest(request: PermissionRequest) {
                if (PermissionRequest.RESOURCE_VIDEO_CAPTURE !in request.resources) return request.deny()
                if (ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    request.grant(request.resources)
                } else {
                    pendingPermission = request
                    cameraPermission.launch(Manifest.permission.CAMERA)
                }
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (web.canGoBack()) web.goBack() else finish()
            }
        })

        if (savedInstanceState != null) web.restoreState(savedInstanceState)
        else web.loadUrl(BuildConfig.WEB_URL.ifBlank { LOCAL_URL })
    }

    private fun cameraIntent(): Intent? {
        val dir = File(cacheDir, "captures").apply { mkdirs() }
        val uri = FileProvider.getUriForFile(this, "$packageName.files", File(dir, "meal-${System.currentTimeMillis()}.jpg"))
        cameraUri = uri
        return Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, uri)
            .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
            .takeIf { it.resolveActivity(packageManager) != null }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    companion object {
        const val LOCAL_URL = "https://appassets.androidplatform.net/assets/mimi/index.html"
    }
}
