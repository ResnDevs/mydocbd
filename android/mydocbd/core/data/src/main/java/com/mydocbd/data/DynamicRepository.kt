package com.mydocbd.data

import com.mydocbd.network.ApiResult
import com.mydocbd.network.apiCall
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.MultipartBody
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.File

/** Carries the API's own readable error text through kotlin.Result. */
class ApiException(message: String, val status: Int? = null) : RuntimeException(message)

private fun <T> ApiResult<T>.toResult(): Result<T> = when (this) {
    is ApiResult.Ok -> Result.success(data)
    is ApiResult.Failure -> Result.failure(ApiException(message, status))
}

/**
 * One repository for every endpoint the app reads or writes untyped.
 *
 * Paths are relative to the API base (`patients`, `lab/worklist`) with no
 * leading slash — Retrofit resolves a leading slash against the host root and
 * would drop the `/api/v1` prefix.
 */
class DynamicRepository(private val api: RawApi) {
    private fun clean(path: String) = path.removePrefix("/")

    suspend fun get(path: String): Result<JsonElement> =
        apiCall { api.get(clean(path)) }.toResult()

    suspend fun post(path: String, body: JsonObject = buildJsonObject {}): Result<JsonElement> =
        apiCall { api.post(clean(path), body) }.toResult()

    suspend fun put(path: String, body: JsonObject = buildJsonObject {}): Result<JsonElement> =
        apiCall { api.put(clean(path), body) }.toResult()

    suspend fun patch(path: String, body: JsonObject = buildJsonObject {}): Result<JsonElement> =
        apiCall { api.patch(clean(path), body) }.toResult()

    suspend fun delete(path: String): Result<JsonElement> =
        apiCall { api.delete(clean(path)) }.toResult()

    suspend fun upload(path: String, file: File, mime: String, type: String?, labSource: String?): Result<JsonElement> {
        val part = MultipartBody.Part.createFormData(
            "file",
            file.name,
            file.asRequestBody(mime.toMediaTypeOrNull()),
        )
        fun text(v: String?): RequestBody? = v?.takeIf { it.isNotBlank() }?.toRequestBody("text/plain".toMediaTypeOrNull())
        return apiCall { api.upload(clean(path), part, text(type), text(labSource)) }.toResult()
    }
}
