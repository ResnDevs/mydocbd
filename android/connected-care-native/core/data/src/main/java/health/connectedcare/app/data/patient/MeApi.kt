package health.connectedcare.app.data.patient

import health.connectedcare.app.model.Appointment
import health.connectedcare.app.model.HistoryEvent
import health.connectedcare.app.model.Medicine
import health.connectedcare.app.model.MessageResponse
import health.connectedcare.app.model.PatientProfile
import retrofit2.Response
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Path

interface MeApi {
    @GET("me")
    suspend fun profile(): Response<PatientProfile>

    @GET("me/appointments")
    suspend fun appointments(): Response<List<Appointment>>

    @GET("me/medicines")
    suspend fun medicines(): Response<List<Medicine>>

    @GET("me/history")
    suspend fun history(): Response<List<HistoryEvent>>

    @POST("me/medicines/{id}/taken")
    suspend fun markTaken(@Path("id") doseId: String): Response<MessageResponse>
}
