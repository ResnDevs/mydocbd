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

    // ---- F3: patient round-out ----
    suspend fun history(): ApiResult<List<PatientHistoryEvent>> = apiCall { api.history() }
    suspend fun vitals(): ApiResult<List<Vital>> = apiCall { api.vitals() }
    suspend fun recordVital(body: RecordVitalBody): ApiResult<OkResponse> = apiCall { api.recordVital(body) }
    suspend fun reminders(): ApiResult<List<Reminder>> = apiCall { api.reminders() }
    suspend fun reminderTaken(id: String): ApiResult<OkResponse> = apiCall { api.reminderTaken(id) }
    suspend fun refills(): ApiResult<List<Refill>> = apiCall { api.refills() }
    suspend fun family(): ApiResult<List<FamilyMember>> = apiCall { api.family() }
    suspend fun addFamily(body: AddFamilyBody): ApiResult<OkResponse> = apiCall { api.addFamily(body) }
    suspend fun searchDonors(bloodGroup: String?, district: String?): ApiResult<BloodSearchPage> = apiCall { api.searchDonors(bloodGroup?.ifBlank { null }, district?.ifBlank { null }) }
    suspend fun bloodStats(): ApiResult<BloodStats> = apiCall { api.bloodStats() }
    suspend fun requestBlood(body: BloodRequestBody): ApiResult<OkResponse> = apiCall { api.requestBlood(body) }
    suspend fun aiChat(message: String, history: List<PatientAiTurn>): ApiResult<PatientAiResponse> = apiCall { api.aiChat(PatientAiBody(message, history)) }
}
