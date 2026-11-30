package app.mimi.food.ai

import android.content.Context

/** AI mode chosen on the AI Diagnostics screen, kept between app launches. */
object AiSettings {
    private const val PREFS = "mimi-ai-settings"
    @Volatile var mode: AiMode = AiMode.PREFER_ON_DEVICE; private set
    @Volatile var qualityFallback: Boolean = true; private set

    fun load(ctx: Context) {
        val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        mode = runCatching { AiMode.valueOf(p.getString("mode", null) ?: "") }.getOrDefault(AiMode.PREFER_ON_DEVICE)
        qualityFallback = p.getBoolean("quality", true)
    }

    fun update(ctx: Context, mode: AiMode = this.mode, qualityFallback: Boolean = this.qualityFallback) {
        this.mode = mode
        this.qualityFallback = qualityFallback
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString("mode", mode.name).putBoolean("quality", qualityFallback).apply()
    }
}
