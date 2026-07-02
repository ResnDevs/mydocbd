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
}
