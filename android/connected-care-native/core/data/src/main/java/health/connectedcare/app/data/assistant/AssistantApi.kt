package health.connectedcare.app.data.assistant

import health.connectedcare.app.model.AssistantDashboard
import health.connectedcare.app.model.CreatePatientRequest
import health.connectedcare.app.model.DoctorAppointment
import health.connectedcare.app.model.Paginated
import health.connectedcare.app.model.PatientListItem
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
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
}
