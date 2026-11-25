package app.mimi.food.web

import java.net.URI

/**
 * Checklist bảo mật P0 (chi phí AI, mục 15/16 quyền tối thiểu): chỉ trang của chính Mimi được dùng
 * cầu nối window.mimiNativeAI. Trang ngoài (link cửa hàng Channel3, Google Calendar…) mở bằng trình
 * duyệt của máy, không bao giờ chạy trong WebView có cầu nối, nên không gọi được Gemini bằng App Check của app.
 *
 * Thuần Kotlin (java.net.URI) để test được trên JVM.
 */
object Origins {
    const val LOCAL = "https://appassets.androidplatform.net"

    /** Origin dạng "scheme://host[:port]" viết thường, hoặc null nếu URL không hợp lệ / không phải https. */
    fun of(url: String?): String? {
        if (url.isNullOrBlank()) return null
        val u = runCatching { URI(url.trim()) }.getOrNull() ?: return null
        val scheme = u.scheme?.lowercase() ?: return null
        val host = u.host?.lowercase() ?: return null
        if (scheme != "https") return null
        if (u.rawUserInfo != null) return null
        return if (u.port == -1 || u.port == 443) "https://$host" else "https://$host:${u.port}"
    }

    /** Các origin được phép: bản đóng gói trong APK, và bản web live nếu build với MIMI_WEB_URL. */
    fun allowed(webUrl: String): Set<String> = setOfNotNull(LOCAL, of(webUrl))

    fun isAllowed(url: String?, allowed: Set<String>): Boolean = of(url)?.let { it in allowed } ?: false
}
