package app.mimi.food.data

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build

object Device {
    fun isOnline(ctx: Context): Boolean {
        val cm = ctx.getSystemService(ConnectivityManager::class.java) ?: return false
        val caps = cm.getNetworkCapabilities(cm.activeNetwork) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
    }

    val model: String get() = "${Build.MANUFACTURER} ${Build.MODEL} (Android ${Build.VERSION.RELEASE}, API ${Build.VERSION.SDK_INT})"

    /**
     * Token App Check debug mà DebugAppCheckProvider lưu trong SharedPreferences của app.
     * Chỉ để hiện cho bạn copy vào Firebase console; null nếu provider chưa tạo token (chưa gọi cloud lần nào).
     */
    fun appCheckDebugToken(ctx: Context): String? {
        val dir = java.io.File(ctx.applicationInfo.dataDir, "shared_prefs")
        val names = dir.listFiles()?.map { it.name.removeSuffix(".xml") }
            ?.filter { it.startsWith("com.google.firebase.appcheck.debug") } ?: return null
        val uuid = Regex("^[0-9a-fA-F-]{36}$")
        for (n in names) {
            val values = ctx.getSharedPreferences(n, Context.MODE_PRIVATE).all.values
            values.firstOrNull { it is String && uuid.matches(it) }?.let { return it as String }
        }
        return null
    }
}
