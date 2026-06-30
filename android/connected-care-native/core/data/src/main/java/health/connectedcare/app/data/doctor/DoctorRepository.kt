package health.connectedcare.app.data.doctor

import health.connectedcare.app.data.safeCall
import health.connectedcare.app.model.DoctorAppointment
import health.connectedcare.app.model.DoctorDashboard
import health.connectedcare.app.model.Drug
import health.connectedcare.app.model.PatientListItem
import health.connectedcare.app.network.ApiResult
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class DoctorRepository @Inject constructor(
    private val api: DoctorApi,
) {
    suspend fun dashboard(): ApiResult<DoctorDashboard> = safeCall { api.dashboard() }

    suspend fun patients(): ApiResult<List<PatientListItem>> =
        when (val r = safeCall { api.patients() }) {
            is ApiResult.Success -> ApiResult.Success(r.data.items)
            is ApiResult.Failure -> r
        }

    suspend fun appointments(): ApiResult<List<DoctorAppointment>> =
        when (val r = safeCall { api.appointments() }) {
            is ApiResult.Success -> ApiResult.Success(r.data.items)
            is ApiResult.Failure -> r
        }

    suspend fun searchDrugs(query: String): ApiResult<List<Drug>> = safeCall { api.drugs(query) }
}
