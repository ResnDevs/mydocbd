package health.connectedcare.nativeapp.data.doctor

import health.connectedcare.nativeapp.data.assistant.NewPatientBody
import okhttp3.MultipartBody
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.Multipart
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.PUT
import retrofit2.http.Part
import retrofit2.http.Path
import retrofit2.http.Query

interface DoctorApi {
    @GET("dashboard/doctor")
    suspend fun dashboard(): DoctorDashboard

    @GET("me/doctor/chambers")
    suspend fun chambers(): List<Chamber>

    @GET("queue/state")
    suspend fun queueState(@Query("chamberId") chamberId: String): QueueState

    @POST("queue/call-next")
    suspend fun callNext(@Body body: ChamberIdBody): QueueEntry

    @POST("queue/complete")
    suspend fun complete(@Body body: ChamberIdBody): OkResponse

    @POST("queue/skip")
    suspend fun skip(@Body body: ChamberIdBody): OkResponse

    @GET("patients")
    suspend fun patients(@Query("page") page: Int, @Query("limit") limit: Int): PatientPage

    @GET("patients/search")
    suspend fun searchPatients(@Query("q") q: String, @Query("limit") limit: Int): PatientSearchResult

    @POST("patients")
    suspend fun createPatient(@Body body: NewPatientBody): Patient

    @GET("patients/{id}")
    suspend fun patient(@Path("id") id: String): Patient

    @GET("patients/{id}/vitals/history")
    suspend fun vitalsHistory(@Path("id") id: String): VitalsHistory

    @GET("patients/{id}/history")
    suspend fun patientHistory(@Path("id") id: String): List<HistoryEvent>

    @POST("patients/{id}/vitals")
    suspend fun recordVitals(@Path("id") id: String, @Body body: RecordVitalsBody): OkResponse

    @GET("drugs")
    suspend fun drugs(@Query("q") q: String, @Query("limit") limit: Int): List<Drug>

    @GET("patients/{patientId}/prescriptions/draft")
    suspend fun fetchDraft(@Path("patientId") patientId: String): PrescriptionDraftLoad

    @POST("prescriptions")
    suspend fun createDraft(@Body body: SaveDraftBody): PrescriptionDraft

    @PUT("prescriptions/{id}")
    suspend fun updateDraft(@Path("id") id: String, @Body body: SaveDraftBody): PrescriptionDraft

    @POST("prescriptions/{id}/issue")
    suspend fun issueDraft(@Path("id") id: String, @Body body: IssueBody): IssueResult

    @GET("appointments")
    suspend fun appointments(): AppointmentPage

    @GET("appointments/requests")
    suspend fun appointmentRequests(): List<AppointmentRequest>

    @POST("appointments/requests/{id}/approve")
    suspend fun approveRequest(@Path("id") id: String): Appointment

    // ---- F2: doctor round-out ----
    @GET("drugs/classes")
    suspend fun drugClasses(): List<DrugClass>

    @POST("drugs/{id}/favorite")
    suspend fun addFavorite(@Path("id") id: String): OkResponse

    @DELETE("drugs/{id}/favorite")
    suspend fun removeFavorite(@Path("id") id: String): OkResponse

    @GET("doctor/follow-ups")
    suspend fun followUps(): List<FollowUp>

    @POST("doctor/follow-ups/{patientId}/remind")
    suspend fun remindFollowUp(@Path("patientId") patientId: String): RemindResponse

    @GET("doctor/analytics")
    suspend fun analytics(): DoctorAnalytics

    @GET("assistants")
    suspend fun assistants(): List<AssistantLink>

    @POST("assistants/invites")
    suspend fun inviteAssistant(@Body body: InviteAssistantBody): OkResponse

    @POST("assistants/{id}/revoke")
    suspend fun revokeAssistant(@Path("id") id: String): OkResponse

    @GET("doctor/profile")
    suspend fun profile(): DoctorProfile

    @PATCH("doctor/profile")
    suspend fun updateProfile(@Body body: UpdateProfileBody): DoctorProfile

    @Multipart
    @POST("doctor/profile/avatar")
    suspend fun uploadAvatar(@Part file: MultipartBody.Part): OkResponse

    @Multipart
    @POST("doctor/profile/signature")
    suspend fun uploadSignature(@Part file: MultipartBody.Part): OkResponse

    @POST("me/doctor/chambers")
    suspend fun createChamber(@Body body: CreateChamberBody): Chamber

    @DELETE("me/doctor/chambers/{id}")
    suspend fun deleteChamber(@Path("id") id: String): OkResponse

    @POST("ai/chat")
    suspend fun aiChat(@Body body: AiChatBody): AiChatResponse

    @GET("billing/subscription")
    suspend fun subscription(): Subscription

    @GET("billing/plans")
    suspend fun plans(): List<BillingPlan>

    @POST("billing/pay")
    suspend fun pay(@Body body: PayBody): PayResponse

    @GET("messages/inbox")
    suspend fun inbox(): List<InboxThread>

    @GET("patients/{id}/messages")
    suspend fun patientMessages(@Path("id") id: String): List<ChatMessage>

    @POST("patients/{id}/messages")
    suspend fun sendMessage(@Path("id") id: String, @Body body: SendMessageBody): OkResponse
}
