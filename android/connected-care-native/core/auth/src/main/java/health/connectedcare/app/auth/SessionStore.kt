package health.connectedcare.app.auth

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import health.connectedcare.app.model.Session
import kotlinx.serialization.json.Json

/**
 * Persists the auth [Session] to a [SharedPreferences]. Production uses
 * [encrypted] (EncryptedSharedPreferences, AES256-GCM, key in Android Keystore);
 * tests inject a plain in-memory SharedPreferences so logic is verifiable without the Keystore.
 */
class SessionStore(private val prefs: SharedPreferences) {
    private val json = Json { ignoreUnknownKeys = true; explicitNulls = false }

    fun save(session: Session) {
        prefs.edit().putString(KEY, json.encodeToString(Session.serializer(), session)).apply()
    }

    fun load(): Session? = prefs.getString(KEY, null)?.let { raw ->
        runCatching { json.decodeFromString(Session.serializer(), raw) }.getOrNull()
    }

    fun token(): String? = load()?.token

    fun clear() {
        prefs.edit().clear().apply()
    }

    companion object {
        private const val FILE = "cc_native_session"
        private const val KEY = "session"

        fun encrypted(context: Context): SessionStore {
            val masterKey = MasterKey.Builder(context)
                .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                .build()
            val prefs = EncryptedSharedPreferences.create(
                context,
                FILE,
                masterKey,
                EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
            )
            return SessionStore(prefs)
        }
    }
}
