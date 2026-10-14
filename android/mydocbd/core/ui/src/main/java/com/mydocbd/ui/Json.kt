package com.mydocbd.ui

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * Reading server JSON without a DTO per endpoint.
 *
 * Every accessor is total: a missing key, a null, or a type that isn't what the
 * screen expected returns null rather than throwing, so one unexpected field
 * cannot take down a screen a clinician is mid-consultation on.
 */

fun JsonElement?.jobj(): JsonObject? = this as? JsonObject

fun JsonElement?.jarr(): JsonArray? = this as? JsonArray

/** Elements of an array, or an empty list for anything else. */
fun JsonElement?.list(): List<JsonElement> = (this as? JsonArray)?.toList() ?: emptyList()

/** Walk a dotted path: `stats.patients`, `patient.name`. Array indices allowed: `items.0.name`. */
fun JsonElement?.at(path: String): JsonElement? {
    var cur: JsonElement? = this
    for (seg in path.split('.')) {
        if (seg.isEmpty()) continue
        cur = when (val c = cur) {
            is JsonObject -> c[seg]
            is JsonArray -> seg.toIntOrNull()?.let { c.getOrNull(it) }
            else -> null
        }
        if (cur == null || cur is JsonNull) return null
    }
    return cur
}

/**
 * A value rendered for a person to read.
 *
 * Booleans become Yes/No and whole doubles lose their `.0`, because kotlinx
 * parses every JSON number as a double and `Age 34.0` reads as a bug.
 */
fun JsonElement?.asText(): String? = when (val e = this) {
    null, is JsonNull -> null
    is JsonPrimitive -> when {
        // The API returns ISO-8601 everywhere. Rendering it raw puts
        // "2026-10-10T20:26:28.852Z" in front of a doctor reading an appointment
        // time, so timestamps are localised before they reach a screen.
        e.isString -> e.content.takeIf { it.isNotBlank() }?.let(::prettyDate)
        e.content == "true" -> "Yes"
        e.content == "false" -> "No"
        else -> e.content.removeSuffix(".0").takeIf { it.isNotBlank() }
    }
    is JsonArray -> e.mapNotNull { it.asText() }.joinToString(", ").takeIf { it.isNotBlank() }
    is JsonObject -> NAME_KEYS.firstNotNullOfOrNull { e[it].asText() }
}

private val NAME_KEYS = listOf("name", "title", "label", "fullName", "displayName", "email", "phone")

/** First dotted path that yields readable text. */
fun JsonElement?.firstText(vararg paths: String): String? =
    paths.firstNotNullOfOrNull { at(it).asText() }

fun JsonElement?.firstText(paths: List<String>): String? =
    paths.firstNotNullOfOrNull { at(it).asText() }

fun JsonElement?.num(path: String): Double? =
    (at(path) as? JsonPrimitive)?.content?.toDoubleOrNull()

fun JsonElement?.int(path: String): Int? = num(path)?.toInt()

fun JsonElement?.bool(path: String): Boolean? =
    (at(path) as? JsonPrimitive)?.content?.let { if (it == "true") true else if (it == "false") false else null }

/**
 * Find the array a list endpoint returned.
 *
 * The API is not consistent — some routes return a bare array, some wrap it in
 * `items`, some in `rows` or `orders`. Rather than hard-code the wrapper per
 * screen and break when one changes, look for the usual names and then fall
 * back to the first array of objects in the response.
 */
fun JsonElement?.findRows(collection: String? = null): List<JsonElement> {
    if (collection != null) return at(collection).list()
    (this as? JsonArray)?.let { return it.toList() }
    val obj = this as? JsonObject ?: return emptyList()
    for (k in ROW_KEYS) obj[k].jarr()?.let { return it.toList() }
    return obj.values.firstOrNull { v -> v is JsonArray && v.any { it is JsonObject } }.list()
}

private val ROW_KEYS = listOf(
    "items", "rows", "data", "results", "list", "records",
    "patients", "doctors", "orders", "invoices", "payments", "users",
    "organizations", "appointments", "prescriptions", "drugs", "logs", "entries",
)

/** `createdAt` -> `Created at`, `priceBdt` -> `Price BDT`. For fallback rendering. */
fun humanizeKey(key: String): String {
    val spaced = key.replace(Regex("([a-z0-9])([A-Z])"), "$1 $2").replace('_', ' ')
    val words = spaced.split(' ').filter { it.isNotBlank() }.map { w ->
        if (w.lowercase() in ACRONYMS) w.uppercase() else w.lowercase()
    }
    return words.joinToString(" ").replaceFirstChar { it.uppercase() }
}

private val ACRONYMS = setOf("bdt", "id", "sms", "api", "url", "otp", "ai", "qr", "nid", "cms")

/** Scalar fields of a row, in wire order — the safety net when no key matched. */
fun JsonObject.scalarPairs(limit: Int = 6): List<Pair<String, String>> =
    entries.asSequence()
        .filter { it.value is JsonPrimitive || it.value is JsonArray }
        .filter { it.key !in HIDDEN_KEYS }
        .mapNotNull { (k, v) -> v.asText()?.let { humanizeKey(k) to it } }
        .take(limit)
        .toList()

private val HIDDEN_KEYS = setOf("id", "orgId", "organizationId", "userId", "doctorId", "patientId", "createdById")

private val ISO = Regex("""^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})$""")

/**
 * An ISO-8601 instant as a person would read it, in the phone's own zone.
 *
 * Anything that is not unambiguously a timestamp is returned untouched — a drug
 * name or an id must never be reinterpreted as a date.
 */
private fun prettyDate(raw: String): String {
    if (!ISO.matches(raw)) return raw
    return runCatching {
        val instant = java.time.Instant.parse(raw)
        java.time.format.DateTimeFormatter
            .ofPattern("d MMM yyyy, h:mm a")
            .withZone(java.time.ZoneId.systemDefault())
            .format(instant)
    }.getOrDefault(raw)
}
