package health.connectedcare.app.data.doctor

import health.connectedcare.app.model.AiChatRequest
import health.connectedcare.app.model.AiChatResponse
import health.connectedcare.app.model.AssistantListItem
import health.connectedcare.app.model.BillingPayment
import health.connectedcare.app.model.BillingStatus
import health.connectedcare.app.model.Chamber
import health.connectedcare.app.model.DoctorAnalytics
import health.connectedcare.app.model.DoctorAppointment
import health.connectedcare.app.model.DoctorDashboard
import health.connectedcare.app.model.DoctorProfile
import health.connectedcare.app.model.Drug
import health.connectedcare.app.model.FaqResponse
import health.connectedcare.app.model.FollowUpEntry
import health.connectedcare.app.model.IssuePrescriptionRequest
import health.connectedcare.app.model.IssuePrescriptionResponse
import health.connectedcare.app.model.MessageThread
import health.connectedcare.app.model.Paginated
import health.connectedcare.app.model.PatientListItem
import health.connectedcare.app.model.QueueState
import health.connectedcare.app.model.TeleconsultRoom
import health.connectedcare.app.model.UploadResponse
import okhttp3.MultipartBody
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.Multipart
import retrofit2.http.POST
import retrofit2.http.Part
import retrofit2.http.Path
import retrofit2.http.Query

interface DoctorApi {
    @GET("dashboard/doctor")
    suspend fun dashboard(): Response<DoctorDashboard>

    @GET("patients")
    suspend fun patients(@Query("limit") limit: Int = 100): Response<Paginated<PatientListItem>>

    @GET("appointments")
    suspend fun appointments(@Query("limit") limit: Int = 100): Response<Paginated<DoctorAppointment>>

    @GET("drugs")
    suspend fun drugs(@Query("q") query: String): Response<List<Drug>>

    @GET("chambers")
    suspend fun chambers(): Response<List<Chamber>>

    @GET("queue/state")
    suspend fun queueState(@Query("chamberId") chamberId: String? = null): Response<QueueState>

    @POST("queue/call-next")
    suspend fun callNext(@Body body: Map<String, String?> = emptyMap()): Response<Unit>

    @POST("queue/complete")
    suspend fun complete(@Body body: Map<String, String?> = emptyMap()): Response<Unit>

    @POST("queue/skip")
    suspend fun skip(@Body body: Map<String, String?> = emptyMap()): Response<Unit>

    @GET("doctor/follow-ups")
    suspend fun followUps(): Response<List<FollowUpEntry>>

    @GET("doctor/analytics")
    suspend fun analytics(): Response<DoctorAnalytics>

    @GET("doctor/assistants")
    suspend fun assistants(): Response<List<AssistantListItem>>

    @GET("messages/inbox")
    suspend fun messages(): Response<List<MessageThread>>

    @POST("prescriptions")
    suspend fun issuePrescription(@Body body: IssuePrescriptionRequest): Response<IssuePrescriptionResponse>

    @GET("me")
    suspend fun profile(): Response<DoctorProfile>

    @GET("billing/status")
    suspend fun billingStatus(): Response<BillingStatus>

    @GET("billing/payments")
    suspend fun billingPayments(@Query("limit") limit: Int = 20): Response<List<BillingPayment>>

    @GET("faq")
    suspend fun faq(@Query("role") role: String = "doctor"): Response<FaqResponse>

    @POST("ai/chat")
    suspend fun aiChat(@Body body: AiChatRequest): Response<AiChatResponse>

    @GET("appointments/{id}/teleconsult")
    suspend fun teleconsult(@Path("id") apptId: String): Response<TeleconsultRoom>

    @Multipart
    @POST("doctor/profile/avatar")
    suspend fun uploadAvatar(@Part file: MultipartBody.Part): Response<UploadResponse>

    @Multipart
    @POST("doctor/profile/signature")
    suspend fun uploadSignature(@Part file: MultipartBody.Part): Response<UploadResponse>
}
