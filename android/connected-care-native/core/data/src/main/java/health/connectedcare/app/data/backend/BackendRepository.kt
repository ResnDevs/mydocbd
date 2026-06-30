package health.connectedcare.app.data.backend

import health.connectedcare.app.data.safeCall
import health.connectedcare.app.model.PlatformOrg
import health.connectedcare.app.model.PlatformOverview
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
}
