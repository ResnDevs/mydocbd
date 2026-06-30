package health.connectedcare.app.data.org

import health.connectedcare.app.data.safeCall
import health.connectedcare.app.model.OrgDoctor
import health.connectedcare.app.model.OrgInfo
import health.connectedcare.app.network.ApiResult
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class OrgRepository @Inject constructor(
    private val api: OrgApi,
) {
    suspend fun overview(): ApiResult<OrgInfo> = safeCall { api.overview() }
    suspend fun billing(): ApiResult<OrgInfo> = safeCall { api.billing() }
    suspend fun doctors(): ApiResult<List<OrgDoctor>> = safeCall { api.doctors() }
}
