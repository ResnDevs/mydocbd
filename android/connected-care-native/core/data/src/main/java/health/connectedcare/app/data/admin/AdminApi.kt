package health.connectedcare.app.data.admin

import health.connectedcare.app.model.AdminDashboard
import health.connectedcare.app.model.AdminDoctor
import health.connectedcare.app.model.DoctorAppointment
import health.connectedcare.app.model.Paginated
import health.connectedcare.app.model.PatientListItem
import retrofit2.Response
import retrofit2.http.GET
import retrofit2.http.Query

interface AdminApi {
    @GET("dashboard/admin")
    suspend fun dashboard(): Response<AdminDashboard>

    @GET("patients")
    suspend fun patients(@Query("limit") limit: Int = 100): Response<Paginated<PatientListItem>>

    @GET("appointments")
    suspend fun appointments(@Query("limit") limit: Int = 100): Response<Paginated<DoctorAppointment>>

    @GET("admin/doctors")
    suspend fun doctors(): Response<List<AdminDoctor>>
}
