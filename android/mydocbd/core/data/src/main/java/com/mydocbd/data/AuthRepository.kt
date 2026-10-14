package com.mydocbd.data

import com.mydocbd.network.ApiResult
import com.mydocbd.network.apiCall
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/** One profile on a phone number that has more than one. */
data class AccountChoice(
    val userId: String,
    val role: String,
    val name: String,
    val organizationName: String,
    val label: String,
)

/**
 * Everything the sign-in and sign-up screens talk to.
 *
 * Untyped like the rest of the ported screens: these payloads carry optional,
 * environment-dependent fields — `debugOtp` only when the SMS gateway is in demo
 * mode, `accounts` only on a 409 — and a DTO would either drop them or fail to
 * parse when they are absent.
 */
class AuthRepository(private val api: RawApi) {

    suspend fun sendOtp(contact: String): Result<JsonElement> = call("auth/otp/send") {
        put("contact", contact.trim())
    }

    suspend fun verifyOtp(contact: String, code: String, userId: String? = null): Result<JsonElement> =
        call("auth/otp/verify") {
            put("contact", contact.trim())
            put("code", code.trim())
            userId?.let { put("userId", it) }
        }

    suspend fun forgotPassword(contact: String): Result<JsonElement> = call("auth/forgot-password") {
        put("contact", contact.trim())
    }

    suspend fun registerSendOtp(contact: String): Result<JsonElement> = call("auth/register/send-otp") {
        put("contact", contact.trim())
    }

    suspend fun registerVerifyOtp(contact: String, code: String): Result<JsonElement> =
        call("auth/register/verify-otp") {
            put("contact", contact.trim())
            put("code", code.trim())
        }

    /**
     * Patient sign-up — the only self-service role.
     *
     * A doctor's account is tied to a clinic and a subscription, and an
     * assistant's to an invite, so neither can honestly be created from a phone
     * without a chamber behind it. The web makes the same split.
     */
    suspend fun registerPatient(
        signupToken: String,
        name: String,
        password: String,
        age: Int,
        sex: String,
        blood: String,
        phone: String?,
        email: String?,
    ): Result<JsonElement> = call("auth/register/patient") {
        put("signupToken", signupToken)
        put("name", name.trim())
        put("password", password)
        put("age", age)
        put("sex", sex)
        put("blood", blood)
        phone?.takeIf { it.isNotBlank() }?.let { put("phone", it.trim()) }
        email?.takeIf { it.isNotBlank() }?.let { put("email", it.trim()) }
    }

    private suspend fun call(
        path: String,
        body: kotlinx.serialization.json.JsonObjectBuilder.() -> Unit,
    ): Result<JsonElement> = when (val r = apiCall { api.post(path, buildJsonObject(body)) }) {
        is ApiResult.Ok -> Result.success(r.data)
        is ApiResult.Failure -> Result.failure(AuthException(r.message, r.code, r.body))
    }
}

/** Carries the API's message plus the parts of the body a caller may need. */
class AuthException(
    message: String,
    val code: String? = null,
    val body: String? = null,
) : RuntimeException(message)
