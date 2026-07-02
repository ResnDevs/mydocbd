package health.connectedcare.nativeapp.data.doctor

import health.connectedcare.nativeapp.auth.TokenStore
import health.connectedcare.nativeapp.network.ApiClient
import health.connectedcare.nativeapp.network.ApiResult
import health.connectedcare.nativeapp.network.apiCall

/**
 * Builds a [DoctorRepository] wired to the shared authed Retrofit client. Lives
 * here (not in :app) so the app module never needs Retrofit on its classpath.
 */
fun createDoctorRepository(tokenStore: TokenStore): DoctorRepository =
    DoctorRepository(ApiClient.retrofit(tokenStore).create(DoctorApi::class.java))

class DoctorRepository(private val api: DoctorApi) {
    suspend fun dashboard(): ApiResult<DoctorDashboard> = apiCall { api.dashboard() }
    suspend fun chambers(): ApiResult<List<Chamber>> = apiCall { api.chambers() }
    suspend fun queueState(chamberId: String): ApiResult<QueueState> = apiCall { api.queueState(chamberId) }
    suspend fun callNext(chamberId: String): ApiResult<QueueEntry> = apiCall { api.callNext(ChamberIdBody(chamberId)) }
    suspend fun complete(chamberId: String): ApiResult<OkResponse> = apiCall { api.complete(ChamberIdBody(chamberId)) }
    suspend fun skip(chamberId: String): ApiResult<OkResponse> = apiCall { api.skip(ChamberIdBody(chamberId)) }
    suspend fun patients(page: Int, limit: Int = 50): ApiResult<PatientPage> = apiCall { api.patients(page, limit) }
    suspend fun searchPatients(q: String, limit: Int = 50): ApiResult<PatientSearchResult> = apiCall { api.searchPatients(q, limit) }
    suspend fun patient(id: String): ApiResult<Patient> = apiCall { api.patient(id) }
    suspend fun vitalsHistory(id: String): ApiResult<VitalsHistory> = apiCall { api.vitalsHistory(id) }
    suspend fun patientHistory(id: String): ApiResult<List<HistoryEvent>> = apiCall { api.patientHistory(id) }
    suspend fun recordVitals(id: String, body: RecordVitalsBody): ApiResult<OkResponse> = apiCall { api.recordVitals(id, body) }
    suspend fun drugs(q: String, limit: Int = 20): ApiResult<List<Drug>> = apiCall { api.drugs(q, limit) }
    suspend fun issuePrescription(body: IssuePrescriptionBody): ApiResult<IssuedPrescription> = apiCall { api.issuePrescription(body) }
    suspend fun appointments(): ApiResult<AppointmentPage> = apiCall { api.appointments() }
    suspend fun appointmentRequests(): ApiResult<List<AppointmentRequest>> = apiCall { api.appointmentRequests() }
    suspend fun approveRequest(id: String): ApiResult<Appointment> = apiCall { api.approveRequest(id) }
}
