package health.connectedcare.app.data.admin

import health.connectedcare.app.model.AdminAnalytics
import health.connectedcare.app.model.AdminBillingStatus
import health.connectedcare.app.model.AdminChamber
import health.connectedcare.app.model.AdminDashboard
import health.connectedcare.app.model.AdminDoctor
import health.connectedcare.app.model.AdminOrganization
import health.connectedcare.app.model.AdminPrescription
import health.connectedcare.app.model.AuditEntry
import health.connectedcare.app.model.BillingPlan
import health.connectedcare.app.model.BloodDonorAdmin
import health.connectedcare.app.model.BloodRequest
import health.connectedcare.app.model.Drug
import health.connectedcare.app.model.DoctorAppointment
import health.connectedcare.app.model.MessageThread
import health.connectedcare.app.model.Paginated
import health.connectedcare.app.model.PatientListItem
import health.connectedcare.app.model.Payment
import health.connectedcare.app.model.StaffMember
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.PATCH
import retrofit2.http.Path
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

    @GET("admin/prescriptions")
    suspend fun prescriptions(@Query("limit") limit: Int = 50): Response<List<AdminPrescription>>

    @GET("admin/blood/donors")
    suspend fun bloodDonors(@Query("limit") limit: Int = 50): Response<List<BloodDonorAdmin>>

    @GET("admin/blood/requests")
    suspend fun bloodRequests(@Query("limit") limit: Int = 50): Response<List<BloodRequest>>

    @PATCH("admin/blood/requests/{id}")
    suspend fun updateBloodRequest(@Path("id") id: String, @Body body: Map<String, String>): Response<Unit>

    @GET("billing/status")
    suspend fun adminBillingStatus(): Response<AdminBillingStatus>

    @GET("billing/plans")
    suspend fun billingPlans(): Response<List<BillingPlan>>

    @GET("admin/organization")
    suspend fun organization(): Response<AdminOrganization>

    @GET("audit")
    suspend fun loginLogs(@Query("action") action: String = "user.login", @Query("limit") limit: Int = 50): Response<List<AuditEntry>>
}
