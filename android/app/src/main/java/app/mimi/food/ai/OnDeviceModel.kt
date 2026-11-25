package app.mimi.food.ai

import com.google.firebase.ai.ondevice.DownloadStatus
import com.google.firebase.ai.ondevice.FirebaseAIOnDevice
import com.google.firebase.ai.ondevice.OnDeviceModelStatus
import com.google.firebase.ai.type.PublicPreviewAPI

/** Trạng thái Gemini Nano trên máy (AICore). SDK không tự tải model khi gọi, nên phải tải trước ở đây. */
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

    /** Tải Gemini Nano, báo tiến trình bằng chữ. */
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
     * Tải Gemini Nano cho màn Scan Food: báo phần trăm (0–100, -1 khi chưa biết) và trả trạng thái cuối
     * ("AVAILABLE" khi xong, "FAILED: …" khi lỗi).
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
