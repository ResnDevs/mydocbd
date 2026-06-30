package health.connectedcare.app.common

import androidx.appcompat.app.AppCompatDelegate
import androidx.core.os.LocaleListCompat

enum class AppLang(val tag: String) { EN("en"), BN("bn") }

/** Drives per-app locale via AppCompat. Persisted automatically by AppCompat on API 33+ / backported below. */
object LanguageManager {
    fun apply(lang: AppLang) {
        AppCompatDelegate.setApplicationLocales(LocaleListCompat.forLanguageTags(lang.tag))
    }

    fun current(): AppLang {
        val tags = AppCompatDelegate.getApplicationLocales().toLanguageTags()
        return if (tags.startsWith("bn")) AppLang.BN else AppLang.EN
    }

    fun toggle() {
        apply(if (current() == AppLang.EN) AppLang.BN else AppLang.EN)
    }
}
