package health.connectedcare.nativeapp

import android.content.Context
import health.connectedcare.nativeapp.designsystem.ThemePreference

/** Persists the Light/Dark/System theme choice. Not secret — plain SharedPreferences. */
class ThemeController(context: Context) {
    private val prefs = context.applicationContext
        .getSharedPreferences("cc_theme", Context.MODE_PRIVATE)

    fun current(): ThemePreference =
        runCatching { ThemePreference.valueOf(prefs.getString(KEY, DEFAULT.name)!!) }
            .getOrDefault(DEFAULT)

    fun save(preference: ThemePreference) {
        prefs.edit().putString(KEY, preference.name).apply()
    }

    private companion object {
        const val KEY = "preference"
        val DEFAULT = ThemePreference.LIGHT
    }
}
