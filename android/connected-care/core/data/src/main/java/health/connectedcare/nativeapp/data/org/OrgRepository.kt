package health.connectedcare.nativeapp.data.org

import health.connectedcare.nativeapp.auth.TokenStore
import health.connectedcare.nativeapp.network.ApiClient
import health.connectedcare.nativeapp.network.ApiResult
import health.connectedcare.nativeapp.network.apiCall

fun createOrgRepository(tokenStore: TokenStore): OrgRepository =
    OrgRepository(ApiClient.retrofit(tokenStore).create(OrgApi::class.java))

class OrgRepository(private val api: OrgApi) {
    suspend fun overview(): ApiResult<OrgOverview> = apiCall { api.overview() }
    suspend fun billing(): ApiResult<OrgOverview> = apiCall { api.billing() }
    suspend fun doctors(): ApiResult<List<OrgDoctor>> = apiCall { api.doctors() }
    suspend fun setActive(id: String, active: Boolean): ApiResult<SetActiveResult> = apiCall { api.setActive(id, SetActiveBody(active)) }
    suspend fun createDoctor(body: CreateOrgDoctorBody): ApiResult<Unit> = apiCall { api.createDoctor(body); Unit }
}
