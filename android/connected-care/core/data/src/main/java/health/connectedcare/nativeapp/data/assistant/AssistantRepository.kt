package health.connectedcare.nativeapp.data.assistant

import health.connectedcare.nativeapp.auth.TokenStore
import health.connectedcare.nativeapp.data.doctor.Patient
import health.connectedcare.nativeapp.data.doctor.PatientSearchResult
import health.connectedcare.nativeapp.data.doctor.QueueState
import health.connectedcare.nativeapp.network.ApiClient
import health.connectedcare.nativeapp.network.ApiResult
import health.connectedcare.nativeapp.network.apiCall

fun createAssistantRepository(tokenStore: TokenStore): AssistantRepository =
    AssistantRepository(ApiClient.retrofit(tokenStore).create(AssistantApi::class.java))

class AssistantRepository(private val api: AssistantApi) {
    suspend fun dashboard(): ApiResult<AssistantDashboard> = apiCall { api.dashboard() }
    suspend fun context(): ApiResult<AssistantContext> = apiCall { api.context() }
    suspend fun queueState(chamberId: String): ApiResult<QueueState> = apiCall { api.queueState(chamberId) }
    suspend fun setDiagnosis(id: String, dx: String): ApiResult<OkResponse> = apiCall { api.setDiagnosis(id, DiagnosisBody(dx)) }
    suspend fun searchPatients(q: String): ApiResult<PatientSearchResult> = apiCall { api.searchPatients(q, 50) }
    suspend fun createPatient(body: NewPatientBody): ApiResult<Patient> = apiCall { api.createPatient(body) }
    suspend fun checkIn(chamberId: String, patientId: String, dx: String?): ApiResult<CheckInResult> =
        apiCall { api.checkIn(CheckInBody(chamberId, patientId, dx)) }
}
