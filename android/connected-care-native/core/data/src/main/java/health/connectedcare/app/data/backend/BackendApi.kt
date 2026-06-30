package health.connectedcare.app.data.backend

import health.connectedcare.app.model.AuditEntry
import health.connectedcare.app.model.FeatureFlag
import health.connectedcare.app.model.HealthStatus
import health.connectedcare.app.model.LoginLog
import health.connectedcare.app.model.PlatformOrg
import health.connectedcare.app.model.PlatformOverview
import health.connectedcare.app.model.PlatformPayment
import health.connectedcare.app.model.PlatformSubscription
import health.connectedcare.app.model.PlatformUser
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.PATCH
import retrofit2.http.Path
import retrofit2.http.Query

interface BackendApi {
    @GET("platform/overview")
    suspend fun overview(): Response<PlatformOverview>

    @GET("platform/users")
    suspend fun users(): Response<List<PlatformUser>>

    @GET("platform/organizations")
    suspend fun organizations(): Response<List<PlatformOrg>>

    @GET("platform/subscriptions")
    suspend fun subscriptions(): Response<List<PlatformSubscription>>

    @GET("platform/feature-flags")
    suspend fun featureFlags(): Response<List<FeatureFlag>>

    @PATCH("platform/feature-flags/{key}")
    suspend fun toggleFlag(@Path("key") key: String, @Body body: Map<String, Boolean>): Response<Unit>

    @GET("platform/login-logs")
    suspend fun loginLogs(@Query("limit") limit: Int = 100): Response<List<LoginLog>>

    @GET("platform/payments")
    suspend fun payments(@Query("limit") limit: Int = 100): Response<List<PlatformPayment>>

    @GET("audit")
    suspend fun auditLog(@Query("limit") limit: Int = 100): Response<List<AuditEntry>>

    @GET("../../health")
    suspend fun health(): Response<HealthStatus>
}
