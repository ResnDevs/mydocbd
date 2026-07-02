package health.connectedcare.nativeapp.data.patient

import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Path

interface PatientApi {
    @GET("me")
    suspend fun profile(): PatientProfile

    @GET("me/medicines")
    suspend fun medicines(): List<Medicine>

    @POST("me/medicines/{doseId}/taken")
    suspend fun markTaken(@Path("doseId") doseId: String): OkResponse

    @GET("me/prescriptions")
    suspend fun prescriptions(): List<PatientPrescription>

    @GET("me/appointments")
    suspend fun appointments(): List<PatientAppointment>

    @POST("me/appointments/{id}/cancel")
    suspend fun cancelAppointment(@Path("id") id: String): OkResponse

    @GET("me/queue")
    suspend fun queue(): QueueStatus
}
