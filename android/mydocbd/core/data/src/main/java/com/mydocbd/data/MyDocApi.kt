package com.mydocbd.data

import com.mydocbd.model.*
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Path
import retrofit2.http.Query

/**
 * The API surface, mirroring backend/apps/api/src/routes one-for-one.
 *
 * Grouped by the route file it comes from so a new endpoint has an obvious home
 * and it stays easy to check coverage against the server.
 */
interface MyDocApi {

    // ── auth ────────────────────────────────────────────────────────────────
    @POST("auth/login") suspend fun login(@Body body: LoginRequest): LoginResponse
    @GET("auth/me") suspend fun me(): MeResponse
    @POST("auth/logout") suspend fun logout(): OkResponse

    // ── dashboard ───────────────────────────────────────────────────────────
    @GET("dashboard/doctor") suspend fun doctorDashboard(): DoctorDashboard

    // ── queue ───────────────────────────────────────────────────────────────
    @GET("queue/state") suspend fun queueState(@Query("chamberId") chamberId: String): QueueState
    @POST("queue/call-next") suspend fun callNext(@Body body: ChamberBody): OkResponse
    @POST("queue/complete") suspend fun completeVisit(@Body body: ChamberBody): OkResponse
    @POST("queue/skip") suspend fun skipVisit(@Body body: ChamberBody): OkResponse
    @POST("queue/check-in") suspend fun checkIn(@Body body: CheckInBody): CheckInResult

    // ── patients ────────────────────────────────────────────────────────────
    @GET("patients") suspend fun patients(@Query("page") page: Int = 1, @Query("limit") limit: Int = 50): PatientPage
    @GET("patients/search") suspend fun searchPatients(@Query("q") q: String, @Query("limit") limit: Int = 25): List<Patient>
    @GET("patients/{id}") suspend fun patient(@Path("id") id: String): Patient

    // ── notifications ───────────────────────────────────────────────────────
    @GET("notifications") suspend fun notifications(@Query("limit") limit: Int = 50): List<AppNotification>
}

@kotlinx.serialization.Serializable
data class ChamberBody(val chamberId: String)

@kotlinx.serialization.Serializable
data class CheckInBody(
    val chamberId: String,
    val patientId: String,
    val initialDiagnosis: String? = null,
)

@kotlinx.serialization.Serializable
data class CheckInResult(val token: String = "")

/** The API pages list endpoints; keep the envelope rather than flattening it. */
@kotlinx.serialization.Serializable
data class PatientPage(
    val items: List<Patient> = emptyList(),
    val total: Int = 0,
    val page: Int = 1,
    val hasMore: Boolean = false,
)
