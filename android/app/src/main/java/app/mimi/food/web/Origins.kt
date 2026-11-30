package app.mimi.food.web

import java.net.URI

/**
 * Security checklist P0 (AI cost, items 15/16 least privilege): only Mimi's own pages may use the
 * window.mimiNativeAI bridge. External pages (Channel3 store links, Google Calendar…) open in the device
 * browser, never in the WebView with the bridge, so they cannot call Gemini with the app's App Check.
 *
 * Plain Kotlin (java.net.URI) so it can be tested on the JVM.
 */
object Origins {
    const val LOCAL = "https://appassets.androidplatform.net"

    /** Origin as lower-case "scheme://host[:port]", or null if the URL is invalid / not https. */
    fun of(url: String?): String? {
        if (url.isNullOrBlank()) return null
        val u = runCatching { URI(url.trim()) }.getOrNull() ?: return null
        val scheme = u.scheme?.lowercase() ?: return null
        val host = u.host?.lowercase() ?: return null
        if (scheme != "https") return null
        if (u.rawUserInfo != null) return null
        return if (u.port == -1 || u.port == 443) "https://$host" else "https://$host:${u.port}"
    }

    /** Allowed origins: the build packaged in the APK, and the live web build if built with MIMI_WEB_URL. */
    fun allowed(webUrl: String): Set<String> = setOfNotNull(LOCAL, of(webUrl))

    fun isAllowed(url: String?, allowed: Set<String>): Boolean = of(url)?.let { it in allowed } ?: false
}
