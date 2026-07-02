package health.connectedcare.nativeapp.data.patient

import health.connectedcare.nativeapp.auth.TokenStore
import health.connectedcare.nativeapp.network.ApiClient
import health.connectedcare.nativeapp.network.ApiResult
import health.connectedcare.nativeapp.network.apiCall

/** Builds a PatientRepository on the shared authed Retrofit client (keeps Retrofit out of :app). */
fun createPatientRepository(tokenStore: TokenStore): PatientRepository =
    PatientRepository(ApiClient.retrofit(tokenStore).create(PatientApi::class.java))

class PatientRepository(private val api: PatientApi) {
    suspend fun profile(): ApiResult<PatientProfile> = apiCall { api.profile() }
    suspend fun medicines(): ApiResult<List<Medicine>> = apiCall { api.medicines() }
    suspend fun markTaken(doseId: String): ApiResult<OkResponse> = apiCall { api.markTaken(doseId) }
    suspend fun prescriptions(): ApiResult<List<PatientPrescription>> = apiCall { api.prescriptions() }
    suspend fun appointments(): ApiResult<List<PatientAppointment>> = apiCall { api.appointments() }
    suspend fun cancelAppointment(id: String): ApiResult<OkResponse> = apiCall { api.cancelAppointment(id) }
    suspend fun queue(): ApiResult<QueueStatus> = apiCall { api.queue() }
}
