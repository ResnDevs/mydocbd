package com.mydocbd.feature.auth

import com.mydocbd.data.AccountChoice
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.Json

/** Where the auth screen is. One screen, five states — the web's flow exactly. */
sealed interface AuthStep {
    data object SignIn : AuthStep
    /** Code entry. [forSignUp] separates "prove this is your number" from "sign in". */
    data class Code(val contact: String, val hint: String?, val forSignUp: Boolean) : AuthStep
    data class PickAccount(val contact: String, val password: String?, val accounts: List<AccountChoice>) : AuthStep
    data object Forgot : AuthStep
    data class Register(val contact: String, val signupToken: String) : AuthStep
}

private val lenient = Json { ignoreUnknownKeys = true; isLenient = true }

/** The profiles on a phone, read off a 409 MULTIPLE_ACCOUNTS body. */
fun parseAccounts(body: String?): List<AccountChoice> {
    if (body.isNullOrBlank()) return emptyList()
    val root = runCatching { lenient.parseToJsonElement(body) }.getOrNull() as? JsonObject ?: return emptyList()
    val rows = root["accounts"] as? kotlinx.serialization.json.JsonArray ?: return emptyList()
    return rows.mapNotNull { row ->
        val o = row as? JsonObject ?: return@mapNotNull null
        val id = o.text("userId") ?: return@mapNotNull null
        AccountChoice(
            userId = id,
            role = o.text("role").orEmpty(),
            name = o.text("name").orEmpty(),
            organizationName = o.text("organizationName").orEmpty(),
            label = o.text("label") ?: o.text("name").orEmpty(),
        )
    }
}

/** The code the server echoes back while the SMS gateway is in demo mode. */
fun debugOtpOf(payload: JsonElement?): String? =
    (payload as? JsonObject)?.text("debugOtp")

fun signupTokenOf(payload: JsonElement?): String? =
    (payload as? JsonObject)?.text("signupToken")

private fun JsonObject.text(key: String): String? =
    (this[key] as? JsonPrimitive)?.content?.takeIf { it.isNotBlank() && it != "null" }

fun roleLabel(role: String): String = when (role) {
    "doctor" -> "Doctor"
    "assistant" -> "Assistant"
    "admin" -> "Clinic admin"
    "patient" -> "Patient"
    "org_owner" -> "Organization owner"
    "backend_admin" -> "Platform admin"
    "lab_tech" -> "Lab technologist"
    else -> role.replace('_', ' ').replaceFirstChar { it.uppercase() }
}
