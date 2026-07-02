package health.connectedcare.nativeapp.network

import health.connectedcare.nativeapp.model.ApiErrorEnvelope
import health.connectedcare.nativeapp.model.FlatErrorBody
import retrofit2.HttpException
import java.io.IOException

/** Generic success/error result for portal data calls (no auth-specific cases). */
sealed interface ApiResult<out T> {
    data class Success<T>(val data: T) : ApiResult<T>
    data class Error(val message: String) : ApiResult<Nothing>
}

/**
 * Runs [block], mapping thrown Retrofit/IO errors to [ApiResult.Error] with the
 * backend's real message. Handles both Fastify's flat `{statusCode,error,message}`
 * (where `error` is a string) and the nested `{error:{message}}` shape.
 */
suspend fun <T> apiCall(block: suspend () -> T): ApiResult<T> = try {
    ApiResult.Success(block())
} catch (e: HttpException) {
    val body = e.response()?.errorBody()?.string()
    val msg = body?.let {
        runCatching { ApiJson.decodeFromString(FlatErrorBody.serializer(), it) }.getOrNull()?.message
            ?: runCatching { ApiJson.decodeFromString(ApiErrorEnvelope.serializer(), it) }.getOrNull()?.error?.message
    }
    ApiResult.Error(msg ?: "Something went wrong")
} catch (e: IOException) {
    ApiResult.Error("Cannot reach the server. Check your connection.")
} catch (e: kotlinx.serialization.SerializationException) {
    // Never surface raw parser errors — the screen still works, the row that
    // failed to decode is reported plainly.
    ApiResult.Error("Couldn't read the server response. Pull to retry or update the app.")
} catch (e: Exception) {
    ApiResult.Error(e.message ?: "Something went wrong")
}
