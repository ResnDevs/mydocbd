package health.connectedcare.app.data.backend

import health.connectedcare.app.data.safeCall
import health.connectedcare.app.model.AuditEntry
import health.connectedcare.app.model.FeatureFlag
import health.connectedcare.app.model.HealthStatus
import health.connectedcare.app.model.LoginLog
import health.connectedcare.app.model.PlatformOrg
import health.connectedcare.app.model.PlatformOverview
import health.connectedcare.app.model.PlatformPayment
import health.connectedcare.app.model.PlatformSubscription
import health.connectedcare.app.model.PlatformUser
import health.connectedcare.app.network.ApiResult
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class BackendRepository @Inject constructor(
    private val api: BackendApi,
) {
    suspend fun overview(): ApiResult<PlatformOverview> = safeCall { api.overview() }
    suspend fun users(): ApiResult<List<PlatformUser>> = safeCall { api.users() }
    suspend fun organizations(): ApiResult<List<PlatformOrg>> = safeCall { api.organizations() }
    suspend fun subscriptions(): ApiResult<List<PlatformSubscription>> = safeCall { api.subscriptions() }
    suspend fun featureFlags(): ApiResult<List<FeatureFlag>> = safeCall { api.featureFlags() }
    suspend fun toggleFlag(key: String, enabled: Boolean): ApiResult<Unit> =
        safeCall { api.toggleFlag(key, mapOf("enabled" to enabled)) }
    suspend fun loginLogs(): ApiResult<List<LoginLog>> = safeCall { api.loginLogs() }
    suspend fun payments(): ApiResult<List<PlatformPayment>> = safeCall { api.payments() }
    suspend fun auditLog(): ApiResult<List<AuditEntry>> = safeCall { api.auditLog() }

    suspend fun healthStatus(): ApiResult<HealthStatus> = safeCall { api.health() }
}
