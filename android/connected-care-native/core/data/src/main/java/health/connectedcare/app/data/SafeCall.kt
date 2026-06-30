package health.connectedcare.app.data

import health.connectedcare.app.network.ApiClient
import health.connectedcare.app.network.ApiException
import health.connectedcare.app.network.ApiResult
import health.connectedcare.app.network.ErrorBody
import retrofit2.Response

/** Wraps a Retrofit suspend call into an [ApiResult], decoding the backend error shapes. */
suspend fun <T> safeCall(block: suspend () -> Response<T>): ApiResult<T> = try {
    val res = block()
    if (res.isSuccessful) {
        val body = res.body()
        if (body != null) ApiResult.Success(body)
        else ApiResult.Failure(ApiException("EMPTY", "Empty response", res.code()))
    } else {
        val raw = res.errorBody()?.string().orEmpty()
        val err = ErrorBody.parse(ApiClient.json, raw)
        ApiResult.Failure(ApiException(err?.code ?: "HTTP_${res.code()}", err?.message ?: "Request failed", res.code()))
    }
} catch (e: Exception) {
    ApiResult.Failure(ApiException("NETWORK", e.message ?: "Network error", 0))
}
