package health.connectedcare.app.data.blood

import health.connectedcare.app.data.safeCall
import health.connectedcare.app.model.BloodContactRequest
import health.connectedcare.app.model.BloodDonor
import health.connectedcare.app.model.BloodDonorRegisterRequest
import health.connectedcare.app.model.BloodRequestRequest
import health.connectedcare.app.model.BloodStats
import health.connectedcare.app.model.IdResponse
import health.connectedcare.app.model.Paginated
import health.connectedcare.app.network.ApiResult
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class BloodRepository @Inject constructor(
    private val api: BloodApi,
) {
    suspend fun stats(): ApiResult<BloodStats> = safeCall { api.stats() }

    suspend fun search(bloodGroup: String?, district: String?): ApiResult<Paginated<BloodDonor>> =
        safeCall { api.search(bloodGroup = bloodGroup?.ifBlank { null }, district = district?.ifBlank { null }) }

    suspend fun register(body: BloodDonorRegisterRequest): ApiResult<IdResponse> =
        safeCall { api.register(body) }

    suspend fun request(body: BloodRequestRequest): ApiResult<IdResponse> =
        safeCall { api.request(body) }

    suspend fun contact(body: BloodContactRequest): ApiResult<IdResponse> =
        safeCall { api.contact(body) }
}
