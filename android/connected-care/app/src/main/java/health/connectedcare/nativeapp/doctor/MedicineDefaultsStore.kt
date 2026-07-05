package health.connectedcare.nativeapp.doctor

import android.content.Context
import kotlinx.serialization.Serializable
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

const val DEFAULT_DOSE = "1+0+0"
const val DEFAULT_TIMING = "After meal"
const val DEFAULT_DURATION = "30 days"

val TIMING_OPTIONS = listOf("After meal", "Before meal", "With meal", "Empty stomach", "At bedtime", "As needed")

val COMMON_ADVICE = listOf(
    "Low-salt diet (<5g/day)",
    "Brisk walk 30 min/day",
    "Home BP monitoring twice daily",
    "Sugar-free diet",
    "Plenty of fluids",
    "Avoid smoking and alcohol",
)

@Serializable
data class MedicineDefaults(val dose: String, val timing: String, val duration: String)

private val CLASS_DEFAULTS: Map<String, MedicineDefaults> = mapOf(
    "antibiotic" to MedicineDefaults("1+0+1", "After meal", "7 days"),
    "analgesic" to MedicineDefaults("1+0+0", "After meal", "5 days"),
    "antipyretic" to MedicineDefaults("1+0+0", "After meal", "3 days"),
    "antihistamine" to MedicineDefaults("0+0+1", "At bedtime", "7 days"),
    "antacid" to MedicineDefaults("1+0+1", "Before meal", "14 days"),
    "antihypertensive" to MedicineDefaults("1+0+0", "Empty stomach", "30 days"),
    "antidiabetic" to MedicineDefaults("1+0+0", "Before meal", "30 days"),
)

private fun inferClassDefaults(drugClass: String?): MedicineDefaults? {
    if (drugClass.isNullOrBlank()) return null
    val key = drugClass.lowercase()
    return CLASS_DEFAULTS.entries.firstOrNull { key.contains(it.key) }?.value
}

/**
 * Remembers dose/timing/duration per medicine name on this device. Web keys this
 * per-doctor-user-id in localStorage; this store is device-wide (no per-doctor
 * keying) since a doctor's phone is realistically single-user — a deliberate
 * scope-down documented in docs/superpowers/specs/2026-07-05-doctor-prescribe-parity-design.md.
 */
class MedicineDefaultsStore(context: Context) {
    private val prefs = context.getSharedPreferences("medicine_defaults", Context.MODE_PRIVATE)
    private val json = Json { ignoreUnknownKeys = true }

    private fun key(name: String) = name.trim().lowercase()

    fun get(name: String, drugClass: String? = null): MedicineDefaults {
        val raw = prefs.getString(key(name), null)
        if (raw != null) {
            runCatching { json.decodeFromString<MedicineDefaults>(raw) }.getOrNull()?.let { return it }
        }
        return inferClassDefaults(drugClass) ?: MedicineDefaults(DEFAULT_DOSE, DEFAULT_TIMING, DEFAULT_DURATION)
    }

    fun save(name: String, defaults: MedicineDefaults) {
        if (name.isBlank()) return
        prefs.edit().putString(key(name), json.encodeToString(defaults)).apply()
    }
}
