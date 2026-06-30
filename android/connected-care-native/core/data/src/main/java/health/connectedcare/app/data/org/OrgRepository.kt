package health.connectedcare.app.data.org

import health.connectedcare.app.data.safeCall
import health.connectedcare.app.model.CreateOrgDoctorRequest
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

    suspend fun addDoctor(body: CreateOrgDoctorRequest): ApiResult<OrgDoctor> = safeCall { api.addDoctor(body) }

    suspend fun setDoctorActive(id: String, active: Boolean): ApiResult<Unit> =
        safeCall { api.setDoctorActive(id, mapOf("active" to active)) }
}
