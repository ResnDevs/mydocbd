package health.connectedcare.auth

import android.content.Context
import org.json.JSONObject

class SessionStore(context: Context) {
    private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun saveFromWeb(sessionJson: String, token: String) {
        prefs.edit()
            .putString(KEY_SESSION, sessionJson)
            .putString(KEY_TOKEN, token)
            .apply()
    }

    fun load(): JSONObject? {
        val raw = prefs.getString(KEY_SESSION, null) ?: return null
        return try {
            JSONObject(raw)
        } catch (_: Exception) {
            null
        }
    }

    fun getToken(): String? = prefs.getString(KEY_TOKEN, null)

    fun isLoggedIn(): Boolean = load() != null && getToken() != null

    fun clear() {
        prefs.edit().clear().apply()
    }

    fun sessionJsonForWebView(): String? = prefs.getString(KEY_SESSION, null)

    companion object {
        private const val PREFS_NAME = "cc_session_store"
        private const val KEY_SESSION = "cc_session"
        private const val KEY_TOKEN = "cc_token"
    }
}
