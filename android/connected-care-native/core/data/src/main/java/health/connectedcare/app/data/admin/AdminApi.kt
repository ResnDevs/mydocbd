package health.connectedcare.app.data.admin

import health.connectedcare.app.model.AdminAnalytics
import health.connectedcare.app.model.AdminChamber
import health.connectedcare.app.model.AdminDashboard
import health.connectedcare.app.model.AdminDoctor
import health.connectedcare.app.model.AuditEntry
import health.connectedcare.app.model.Drug
import health.connectedcare.app.model.DoctorAppointment
import health.connectedcare.app.model.MessageThread
import health.connectedcare.app.model.Paginated
import health.connectedcare.app.model.PatientListItem
import health.connectedcare.app.model.Payment
import health.connectedcare.app.model.StaffMember
import retrofit2.Response
import retrofit2.http.GET
import retrofit2.http.Query

interface AdminApi {
    @GET("dashboard/admin")
    suspend fun dashboard(): Response<AdminDashboard>

    @GET("dashboard/admin/analytics")
    suspend fun analytics(): Response<AdminAnalytics>

    @GET("patients")
    suspend fun patients(@Query("limit") limit: Int = 100): Response<Paginated<PatientListItem>>

    @GET("appointments")
    suspend fun appointments(@Query("limit") limit: Int = 100): Response<Paginated<DoctorAppointment>>

    @GET("admin/doctors")
    suspend fun doctors(): Response<List<AdminDoctor>>

    @GET("admin/staff")
    suspend fun staff(): Response<List<StaffMember>>

    @GET("admin/chambers")
    suspend fun chambers(): Response<List<AdminChamber>>

    @GET("drugs")
    suspend fun drugs(@Query("limit") limit: Int = 200): Response<List<Drug>>

    @GET("admin/payments")
    suspend fun payments(@Query("limit") limit: Int = 100): Response<List<Payment>>

    @GET("audit")
    suspend fun auditLog(@Query("limit") limit: Int = 100): Response<List<AuditEntry>>

    @GET("messages/inbox")
    suspend fun messages(): Response<List<MessageThread>>
}
