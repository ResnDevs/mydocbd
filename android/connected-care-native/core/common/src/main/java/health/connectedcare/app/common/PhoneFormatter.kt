package health.connectedcare.app.common

/**
 * Contact normalization — mirrors the web client EXACTLY
 * (frontend/apps/web/src/lib/api.ts `normalizeContact`):
 *   email  -> trimmed + lowercased
 *   phone  -> trimmed + whitespace removed, kept as `01XXXXXXXXX`
 *
 * The backend phone regex is `^01\d{9}$`, so the raw `01…` form must be sent.
 * Do NOT convert to `+880…` — that fails validation ("Invalid Bangladesh phone").
 * The `+88` shown in the UI is a display-only prefix and is never sent.
 */
object PhoneFormatter {
    fun normalize(contact: String): String {
        val trimmed = contact.trim()
        return if (trimmed.contains('@')) trimmed.lowercase() else trimmed.replace(Regex("\\s"), "")
    }

    /** True if the contact looks like an email (vs a phone number). Mirrors backend isEmailContact. */
    fun isEmail(contact: String): Boolean = contact.contains('@')
}
