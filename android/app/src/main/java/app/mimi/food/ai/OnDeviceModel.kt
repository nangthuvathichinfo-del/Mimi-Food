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
}
