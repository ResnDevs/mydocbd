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
}
