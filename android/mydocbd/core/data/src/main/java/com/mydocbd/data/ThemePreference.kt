package com.mydocbd.data

import android.content.Context

/** What the user chose, independent of Compose. Mapped to MdThemeMode by the app. */
enum class ThemeChoice { LIGHT, DARK, SYSTEM }

/**
 * Which theme the user picked, remembered across launches.
 *
 * Plain SharedPreferences, not the encrypted store: this is a display
 * preference, and putting it behind the keystore would make the very first
 * frame wait on a crypto init for no benefit.
 */
class ThemePreference(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences("mydocbd.ui", Context.MODE_PRIVATE)

    var choice: ThemeChoice
        get() = runCatching { ThemeChoice.valueOf(prefs.getString(KEY, null) ?: "SYSTEM") }
            .getOrDefault(ThemeChoice.SYSTEM)
        set(value) = prefs.edit().putString(KEY, value.name).apply()

    private companion object { const val KEY = "theme" }
}
