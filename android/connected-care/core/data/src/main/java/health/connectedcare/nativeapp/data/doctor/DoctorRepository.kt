package health.connectedcare.nativeapp.data.doctor

import health.connectedcare.nativeapp.auth.TokenStore
import health.connectedcare.nativeapp.data.assistant.NewPatientBody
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
    suspend fun createPatient(body: NewPatientBody): ApiResult<Patient> = apiCall { api.createPatient(body) }
    suspend fun searchPatients(q: String, limit: Int = 50): ApiResult<PatientSearchResult> = apiCall { api.searchPatients(q, limit) }
    suspend fun patient(id: String): ApiResult<Patient> = apiCall { api.patient(id) }
    suspend fun vitalsHistory(id: String): ApiResult<VitalsHistory> = apiCall { api.vitalsHistory(id) }
    suspend fun patientHistory(id: String): ApiResult<List<HistoryEvent>> = apiCall { api.patientHistory(id) }
    suspend fun recordVitals(id: String, body: RecordVitalsBody): ApiResult<OkResponse> = apiCall { api.recordVitals(id, body) }
    suspend fun drugs(q: String, limit: Int = 20): ApiResult<List<Drug>> = apiCall { api.drugs(q, limit) }
    suspend fun fetchPrescriptionDraft(patientId: String): ApiResult<PrescriptionDraftLoad> = apiCall { api.fetchDraft(patientId) }
    suspend fun createPrescriptionDraft(body: SaveDraftBody): ApiResult<PrescriptionDraft> = apiCall { api.createDraft(body) }
    suspend fun updatePrescriptionDraft(id: String, body: SaveDraftBody): ApiResult<PrescriptionDraft> = apiCall { api.updateDraft(id, body) }
    suspend fun issuePrescription(id: String, body: IssueBody): ApiResult<IssueResult> = apiCall { api.issueDraft(id, body) }
    suspend fun appointments(): ApiResult<AppointmentPage> = apiCall { api.appointments() }
    suspend fun appointmentRequests(): ApiResult<List<AppointmentRequest>> = apiCall { api.appointmentRequests() }
    suspend fun approveRequest(id: String): ApiResult<Appointment> = apiCall { api.approveRequest(id) }

    // ---- F2: doctor round-out ----
    suspend fun drugClasses(): ApiResult<List<DrugClass>> = apiCall { api.drugClasses() }
    suspend fun addFavorite(id: String): ApiResult<OkResponse> = apiCall { api.addFavorite(id) }
    suspend fun removeFavorite(id: String): ApiResult<OkResponse> = apiCall { api.removeFavorite(id) }
    suspend fun followUps(): ApiResult<List<FollowUp>> = apiCall { api.followUps() }
    suspend fun remindFollowUp(patientId: String): ApiResult<RemindResponse> = apiCall { api.remindFollowUp(patientId) }
    suspend fun analytics(): ApiResult<DoctorAnalytics> = apiCall { api.analytics() }
    suspend fun assistants(): ApiResult<List<AssistantLink>> = apiCall { api.assistants() }
    suspend fun inviteAssistant(name: String, phone: String?, email: String?): ApiResult<OkResponse> =
        apiCall { api.inviteAssistant(InviteAssistantBody(name = name, phone = phone, email = email)) }
    suspend fun revokeAssistant(id: String): ApiResult<OkResponse> = apiCall { api.revokeAssistant(id) }
    suspend fun profile(): ApiResult<DoctorProfile> = apiCall { api.profile() }
    suspend fun updateProfile(body: UpdateProfileBody): ApiResult<DoctorProfile> = apiCall { api.updateProfile(body) }
    suspend fun uploadAvatar(part: okhttp3.MultipartBody.Part): ApiResult<OkResponse> = apiCall { api.uploadAvatar(part) }
    suspend fun uploadSignature(part: okhttp3.MultipartBody.Part): ApiResult<OkResponse> = apiCall { api.uploadSignature(part) }
    suspend fun createChamber(body: CreateChamberBody): ApiResult<Chamber> = apiCall { api.createChamber(body) }
    suspend fun deleteChamber(id: String): ApiResult<OkResponse> = apiCall { api.deleteChamber(id) }
    suspend fun aiChat(message: String, history: List<AiChatTurn>): ApiResult<AiChatResponse> = apiCall { api.aiChat(AiChatBody(message, history)) }
    suspend fun subscription(): ApiResult<Subscription> = apiCall { api.subscription() }
    suspend fun plans(): ApiResult<List<BillingPlan>> = apiCall { api.plans() }
    suspend fun pay(planId: String, gateway: String): ApiResult<PayResponse> = apiCall { api.pay(PayBody(planId, gateway)) }
    suspend fun inbox(): ApiResult<List<InboxThread>> = apiCall { api.inbox() }
    suspend fun patientMessages(id: String): ApiResult<List<ChatMessage>> = apiCall { api.patientMessages(id) }
    suspend fun sendMessage(id: String, body: String): ApiResult<OkResponse> = apiCall { api.sendMessage(id, SendMessageBody(body)) }
}
