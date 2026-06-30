package health.connectedcare.app.data.assistant

import health.connectedcare.app.data.safeCall
import health.connectedcare.app.model.AssistantDashboard
import health.connectedcare.app.model.CreatePatientRequest
import health.connectedcare.app.model.DoctorAppointment
import health.connectedcare.app.model.PatientListItem
import health.connectedcare.app.network.ApiResult
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class AssistantRepository @Inject constructor(
    private val api: AssistantApi,
) {
    suspend fun dashboard(): ApiResult<AssistantDashboard> = safeCall { api.dashboard() }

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

    suspend fun createPatient(body: CreatePatientRequest): ApiResult<PatientListItem> =
        safeCall { api.createPatient(body) }
}
