package health.connectedcare.nativeapp.data.backend

import retrofit2.http.GET
import retrofit2.http.Query

interface BackendApi {
    @GET("platform/overview")
    suspend fun overview(): PlatformOverview

    @GET("platform/organizations")
    suspend fun organizations(): List<PlatformOrg>

    @GET("platform/users")
    suspend fun users(): List<PlatformUser>

    @GET("platform/payments")
    suspend fun payments(): List<PlatformPayment>

    @GET("platform/login-logs")
    suspend fun loginLogs(@Query("limit") limit: Int): List<LoginLog>

    @GET("audit")
    suspend fun audit(@Query("limit") limit: Int): List<BackendAudit>

    // ---- F6: backend all-access ----
    @GET("platform/doctors")
    suspend fun doctors(): List<PlatformDoctor>

    @GET("platform/plans")
    suspend fun plans(): List<PlatformPlan>

    @GET("platform/backups")
    suspend fun backups(): List<Backup>

    @GET("integrations")
    suspend fun integrations(): IntegrationsDto

    @GET("admin/blood/donors")
    suspend fun bloodDonors(): List<PlatformBloodDonor>

    @GET("admin/feature-flags")
    suspend fun featureFlags(): PlatformFlags

    // ---- User management actions (web parity) ----
    @retrofit2.http.PATCH("platform/users/{id}")
    suspend fun updateUser(@retrofit2.http.Path("id") id: String, @retrofit2.http.Body body: UpdateUserBody): PlatformUser

    @retrofit2.http.POST("platform/users/{id}/reset-password")
    suspend fun resetUserPassword(@retrofit2.http.Path("id") id: String): ResetPasswordResult

    @retrofit2.http.DELETE("platform/users/{id}")
    suspend fun deleteUser(@retrofit2.http.Path("id") id: String): kotlinx.serialization.json.JsonObject
}

@kotlinx.serialization.Serializable
data class UpdateUserBody(
    val active: Boolean? = null,
    val name: String? = null,
    val phone: String? = null,
    val role: String? = null,
)

@kotlinx.serialization.Serializable
data class ResetPasswordResult(val ok: Boolean = false, val passwordPlain: String? = null)
