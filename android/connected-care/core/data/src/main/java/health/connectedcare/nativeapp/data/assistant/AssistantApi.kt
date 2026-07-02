package health.connectedcare.nativeapp.data.assistant

import health.connectedcare.nativeapp.data.doctor.AppointmentPage
import health.connectedcare.nativeapp.data.doctor.ChatMessage
import health.connectedcare.nativeapp.data.doctor.InboxThread
import health.connectedcare.nativeapp.data.doctor.Patient
import health.connectedcare.nativeapp.data.doctor.PatientSearchResult
import health.connectedcare.nativeapp.data.doctor.QueueState
import okhttp3.MultipartBody
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.Multipart
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.Part
import retrofit2.http.Path
import retrofit2.http.Query

interface AssistantApi {
    @GET("dashboard/assistant")
    suspend fun dashboard(): AssistantDashboard

    @GET("assistants/context")
    suspend fun context(): AssistantContext

    @GET("queue/state")
    suspend fun queueState(@Query("chamberId") chamberId: String): QueueState

    @PATCH("queue/entries/{id}/diagnosis")
    suspend fun setDiagnosis(@Path("id") id: String, @Body body: DiagnosisBody): OkResponse

    @GET("patients/search")
    suspend fun searchPatients(@Query("q") q: String, @Query("limit") limit: Int): PatientSearchResult

    @POST("patients")
    suspend fun createPatient(@Body body: NewPatientBody): Patient

    @POST("queue/check-in")
    suspend fun checkIn(@Body body: CheckInBody): CheckInResult

    // ---- F4: assistant round-out ----
    @GET("appointments")
    suspend fun appointments(): AppointmentPage

    @GET("messages/inbox")
    suspend fun inbox(): List<InboxThread>

    @GET("patients/{id}/messages")
    suspend fun patientMessages(@Path("id") id: String): List<ChatMessage>

    @POST("patients/{id}/messages")
    suspend fun sendMessage(@Path("id") id: String, @Body body: SendMsgBody): OkResponse

    @GET("patients/{id}/reports")
    suspend fun patientReports(@Path("id") id: String): List<Report>

    @Multipart
    @POST("patients/{id}/reports")
    suspend fun uploadReport(@Path("id") id: String, @Part file: MultipartBody.Part): OkResponse
}
