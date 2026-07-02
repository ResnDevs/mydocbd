package health.connectedcare.nativeapp.data.backend

import health.connectedcare.nativeapp.auth.TokenStore
import health.connectedcare.nativeapp.network.ApiClient
import health.connectedcare.nativeapp.network.ApiResult
import health.connectedcare.nativeapp.network.apiCall

fun createBackendRepository(tokenStore: TokenStore): BackendRepository =
    BackendRepository(ApiClient.retrofit(tokenStore).create(BackendApi::class.java))

class BackendRepository(private val api: BackendApi) {
    suspend fun overview(): ApiResult<PlatformOverview> = apiCall { api.overview() }
    suspend fun organizations(): ApiResult<List<PlatformOrg>> = apiCall { api.organizations() }
    suspend fun users(): ApiResult<List<PlatformUser>> = apiCall { api.users() }
    suspend fun payments(): ApiResult<List<PlatformPayment>> = apiCall { api.payments() }
    suspend fun loginLogs(limit: Int = 100): ApiResult<List<LoginLog>> = apiCall { api.loginLogs(limit) }
    suspend fun audit(limit: Int = 50): ApiResult<List<BackendAudit>> = apiCall { api.audit(limit) }

    // ---- F6: backend all-access ----
    suspend fun doctors(): ApiResult<List<PlatformDoctor>> = apiCall { api.doctors() }
    suspend fun plans(): ApiResult<List<PlatformPlan>> = apiCall { api.plans() }
    suspend fun backups(): ApiResult<List<Backup>> = apiCall { api.backups() }
    suspend fun integrations(): ApiResult<IntegrationsDto> = apiCall { api.integrations() }
    suspend fun bloodDonors(): ApiResult<List<PlatformBloodDonor>> = apiCall { api.bloodDonors() }
    suspend fun featureFlags(): ApiResult<PlatformFlags> = apiCall { api.featureFlags() }

    // ---- User management actions ----
    suspend fun setUserActive(id: String, active: Boolean): ApiResult<PlatformUser> =
        apiCall { api.updateUser(id, UpdateUserBody(active = active)) }
    suspend fun resetUserPassword(id: String): ApiResult<ResetPasswordResult> =
        apiCall { api.resetUserPassword(id) }
    suspend fun deleteUser(id: String): ApiResult<Unit> = apiCall { api.deleteUser(id); Unit }
}
