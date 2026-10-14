package com.mydocbd.network

import com.mydocbd.model.ApiErrorBody
import kotlinx.serialization.json.Json
import retrofit2.HttpException
import java.io.IOException

/**
 * Every network call returns one of these. Errors carry a message a user can
 * act on rather than a stack trace — the API already sends readable ones, so
 * the body is parsed instead of discarded.
 */
sealed interface ApiResult<out T> {
    data class Ok<T>(val data: T) : ApiResult<T>
    data class Failure(
        val message: String,
        val status: Int? = null,
        val code: String? = null,
        /**
         * The raw error body.
         *
         * Kept because some failures carry data the caller must act on rather
         * than just show: a 409 MULTIPLE_ACCOUNTS returns the list of profiles
         * on that phone, and without it a doctor who is also a patient simply
         * cannot sign in.
         */
        val body: String? = null,
    ) : ApiResult<Nothing>
}

val <T> ApiResult<T>.dataOrNull: T? get() = (this as? ApiResult.Ok)?.data

private val lenient = Json { ignoreUnknownKeys = true; isLenient = true }

suspend fun <T> apiCall(block: suspend () -> T): ApiResult<T> = try {
    ApiResult.Ok(block())
} catch (e: HttpException) {
    val raw = runCatching { e.response()?.errorBody()?.string() }.getOrNull()
    val parsed = raw?.let { runCatching { lenient.decodeFromString<ApiErrorBody>(it) }.getOrNull() }
    val msg = parsed?.error?.message ?: parsed?.message ?: when (e.code()) {
        401 -> "Your session has expired. Sign in again."
        402 -> "This clinic's subscription is inactive."
        403 -> "You do not have permission to do that."
        404 -> "Not found."
        429 -> "Too many attempts. Wait a moment and try again."
        in 500..599 -> "The server had a problem. Try again shortly."
        else -> "Request failed (${e.code()})."
    }
    ApiResult.Failure(msg, e.code(), parsed?.error?.code, raw)
} catch (e: IOException) {
    // The most common real-world failure in a Bangladeshi chamber.
    ApiResult.Failure("No connection. Check the network and try again.")
} catch (e: Exception) {
    ApiResult.Failure(e.message ?: "Something went wrong.")
}
