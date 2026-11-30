package app.mimi.food.ai

import com.google.firebase.ai.ondevice.DownloadStatus
import com.google.firebase.ai.ondevice.FirebaseAIOnDevice
import com.google.firebase.ai.ondevice.OnDeviceModelStatus
import com.google.firebase.ai.type.PublicPreviewAPI

/** Gemini Nano status on the device (AICore). The SDK does not download the model on call, so it must be downloaded here first. */
@OptIn(PublicPreviewAPI::class)
object OnDeviceModel {
    suspend fun status(): String = try {
        when (FirebaseAIOnDevice.checkStatus()) {
            OnDeviceModelStatus.AVAILABLE -> "AVAILABLE"
            OnDeviceModelStatus.DOWNLOADABLE -> "DOWNLOADABLE"
            OnDeviceModelStatus.DOWNLOADING -> "DOWNLOADING"
            OnDeviceModelStatus.UNAVAILABLE -> "UNAVAILABLE"
            else -> "UNKNOWN"
        }
    } catch (e: Exception) {
        "ERROR: ${e.message}"
    }

    /** Download Gemini Nano, reporting progress as text. */
    suspend fun download(onProgress: (String) -> Unit) {
        try {
            var total = 0L
            FirebaseAIOnDevice.download().collect { s ->
                when (s) {
                    is DownloadStatus.DownloadStarted -> {
                        total = s.bytesToDownload
                        onProgress("Download started (${total / 1_000_000} MB)")
                    }
                    is DownloadStatus.DownloadInProgress -> {
                        val mb = s.totalBytesDownloaded / 1_000_000
                        onProgress(if (total > 0) "Downloading $mb / ${total / 1_000_000} MB" else "Downloading $mb MB")
                    }
                    is DownloadStatus.DownloadCompleted -> onProgress("Download completed")
                    is DownloadStatus.DownloadFailed -> onProgress("Download failed")
                    else -> onProgress(s.toString())
                }
            }
        } catch (e: Exception) {
            onProgress("Download error: ${e.message}")
        }
    }

    /**
     * Download Gemini Nano for the Scan Food screen: reports percent (0–100, -1 when unknown) and returns the final status
     * ("AVAILABLE" when done, "FAILED: …" on error).
     */
    suspend fun downloadWithPercent(onProgress: (Int) -> Unit): String {
        return try {
            var total = 0L
            var result = "FAILED: no completion"
            FirebaseAIOnDevice.download().collect { s ->
                when (s) {
                    is DownloadStatus.DownloadStarted -> { total = s.bytesToDownload; onProgress(0) }
                    is DownloadStatus.DownloadInProgress ->
                        onProgress(if (total > 0) ((s.totalBytesDownloaded * 100) / total).toInt().coerceIn(0, 99) else -1)
                    is DownloadStatus.DownloadCompleted -> { onProgress(100); result = "AVAILABLE" }
                    is DownloadStatus.DownloadFailed -> result = "FAILED: download failed"
                    else -> Unit
                }
            }
            result
        } catch (e: Exception) {
            "FAILED: ${e.message ?: e.javaClass.simpleName}".take(200)
        }
    }
}
