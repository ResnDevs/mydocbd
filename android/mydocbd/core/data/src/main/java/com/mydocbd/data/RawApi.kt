package com.mydocbd.data

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import okhttp3.MultipartBody
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.Multipart
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.PUT
import retrofit2.http.Part
import retrofit2.http.Url

/**
 * The untyped half of the API.
 *
 * The server exposes ~330 endpoints. Writing a DTO for each would mean 330
 * chances to misspell a field against a server that is still moving, and a
 * mismatch shows up as a blank screen rather than a compile error — the worst
 * failure mode for a clinical app. So reads go through [JsonElement] and the
 * screen names the fields it wants, falling back to rendering whatever the row
 * actually contains. Typed DTOs stay for the handful of shapes the app writes
 * logic against ([com.mydocbd.model.DoctorDashboard], patients, the queue).
 */
interface RawApi {
    @GET suspend fun get(@Url path: String): JsonElement

    @POST suspend fun post(@Url path: String, @Body body: JsonObject): JsonElement

    @PUT suspend fun put(@Url path: String, @Body body: JsonObject): JsonElement

    @PATCH suspend fun patch(@Url path: String, @Body body: JsonObject): JsonElement

    @DELETE suspend fun delete(@Url path: String): JsonElement

    /**
     * Report upload — the whole point of the assistant portal.
     *
     * Part names match what the server reads: it takes the first file part
     * whatever its name, then looks for `type` and `labSource` fields.
     */
    @Multipart
    @POST
    suspend fun upload(
        @Url path: String,
        @Part file: MultipartBody.Part,
        @Part("type") type: okhttp3.RequestBody? = null,
        @Part("labSource") labSource: okhttp3.RequestBody? = null,
    ): JsonElement
}
