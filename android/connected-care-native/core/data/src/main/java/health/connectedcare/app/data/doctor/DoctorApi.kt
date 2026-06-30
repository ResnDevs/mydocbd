package health.connectedcare.app.data.doctor

import health.connectedcare.app.model.DoctorAppointment
import health.connectedcare.app.model.DoctorDashboard
import health.connectedcare.app.model.Drug
import health.connectedcare.app.model.Paginated
import health.connectedcare.app.model.PatientListItem
import retrofit2.Response
import retrofit2.http.GET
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
}
