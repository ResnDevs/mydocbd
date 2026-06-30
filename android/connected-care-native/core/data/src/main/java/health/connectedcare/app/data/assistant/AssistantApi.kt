package health.connectedcare.app.data.assistant

import health.connectedcare.app.model.AssistantDashboard
import health.connectedcare.app.model.CheckInRequest
import health.connectedcare.app.model.CreatePatientRequest
import health.connectedcare.app.model.DeskInvoice
import health.connectedcare.app.model.DoctorAppointment
import health.connectedcare.app.model.MessageThread
import health.connectedcare.app.model.Paginated
import health.connectedcare.app.model.PatientListItem
import health.connectedcare.app.model.QueueState
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Path
import retrofit2.http.Query

interface AssistantApi {
    @GET("dashboard/assistant")
    suspend fun dashboard(): Response<AssistantDashboard>

    @GET("patients")
    suspend fun patients(@Query("limit") limit: Int = 100): Response<Paginated<PatientListItem>>

    @GET("appointments")
    suspend fun appointments(@Query("limit") limit: Int = 100): Response<Paginated<DoctorAppointment>>

    @POST("patients")
    suspend fun createPatient(@Body body: CreatePatientRequest): Response<PatientListItem>

    @GET("queue/state")
    suspend fun queueState(@Query("chamberId") chamberId: String? = null): Response<QueueState>

    @POST("queue/check-in")
    suspend fun checkIn(@Body body: CheckInRequest): Response<Unit>

    @POST("queue/call-next")
    suspend fun callNext(@Body body: Map<String, String?> = emptyMap()): Response<Unit>

    @GET("messages/inbox")
    suspend fun messages(): Response<List<MessageThread>>

    @GET("desk/billing")
    suspend fun deskBilling(): Response<List<DeskInvoice>>

    @POST("desk/billing/{id}/paid")
    suspend fun markPaid(@Path("id") id: String): Response<Unit>
}
