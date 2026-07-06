package health.connectedcare.nativeapp.data.backend

import retrofit2.http.GET
import retrofit2.http.Query

interface BackendApi {
    @GET("platform/overview")
    suspend fun overview(): PlatformOverview

    @GET("platform/organizations")
    suspend fun organizations(): List<PlatformOrg>

    @GET("platform/users")
    suspend fun users(): List<PlatformUser>

    @GET("platform/payments")
    suspend fun payments(@Query("page") page: Int, @Query("limit") limit: Int): List<PlatformPayment>

    @GET("platform/login-logs")
    suspend fun loginLogs(@Query("page") page: Int, @Query("limit") limit: Int): List<LoginLog>

    @GET("audit")
    suspend fun audit(@Query("page") page: Int, @Query("limit") limit: Int): List<BackendAudit>

    // ---- F6: backend all-access ----
    @GET("platform/doctors")
    suspend fun doctors(): List<PlatformDoctor>

    @GET("platform/plans")
    suspend fun plans(): List<PlatformPlan>

    @GET("platform/backups")
    suspend fun backups(@Query("page") page: Int, @Query("limit") limit: Int): List<Backup>

    @GET("integrations")
    suspend fun integrations(): IntegrationsDto

    @GET("admin/blood/donors")
    suspend fun bloodDonors(@Query("page") page: Int, @Query("limit") limit: Int): PlatformBloodDonorPage

    @GET("admin/feature-flags")
    suspend fun featureFlags(): PlatformFlags

    // ---- G2: organizations ----
    @retrofit2.http.POST("platform/organizations")
    suspend fun createOrg(@retrofit2.http.Body body: CreateOrgBody): kotlinx.serialization.json.JsonObject

    @retrofit2.http.PATCH("platform/organizations/{id}")
    suspend fun patchOrg(@retrofit2.http.Path("id") id: String, @retrofit2.http.Body body: PatchOrgBody): kotlinx.serialization.json.JsonObject

    @retrofit2.http.PATCH("platform/organizations/{id}/subscription")
    suspend fun patchOrgSubscription(@retrofit2.http.Path("id") id: String, @retrofit2.http.Body body: OrgSubscriptionBody): kotlinx.serialization.json.JsonObject

    @retrofit2.http.DELETE("platform/organizations/{id}")
    suspend fun deleteOrg(@retrofit2.http.Path("id") id: String): kotlinx.serialization.json.JsonObject

    // ---- G2: plans ----
    @retrofit2.http.POST("platform/plans")
    suspend fun createPlan(@retrofit2.http.Body body: PlanBody): kotlinx.serialization.json.JsonObject

    @retrofit2.http.PATCH("platform/plans/{id}")
    suspend fun patchPlan(@retrofit2.http.Path("id") id: String, @retrofit2.http.Body body: PlanBody): kotlinx.serialization.json.JsonObject

    // ---- G2: staff / broadcast / templates ----
    @retrofit2.http.POST("platform/staff")
    suspend fun createStaff(@retrofit2.http.Body body: CreateStaffBody): kotlinx.serialization.json.JsonObject

    @retrofit2.http.POST("platform/notifications/broadcast")
    suspend fun broadcast(@retrofit2.http.Body body: BroadcastBody): kotlinx.serialization.json.JsonObject

    @GET("platform/sms-templates")
    suspend fun smsTemplates(): List<SmsTemplate>

    @retrofit2.http.PUT("platform/sms-templates/{key}")
    suspend fun putSmsTemplate(@retrofit2.http.Path("key") key: String, @retrofit2.http.Body body: SmsTemplateBody): kotlinx.serialization.json.JsonObject

    // ---- G2: payments / backups / doctors / reset ----
    @retrofit2.http.POST("platform/payments/{id}/refund")
    suspend fun refundPayment(@retrofit2.http.Path("id") id: String): kotlinx.serialization.json.JsonObject

    @retrofit2.http.POST("platform/backups/run")
    suspend fun runBackup(): kotlinx.serialization.json.JsonObject

    @retrofit2.http.PATCH("platform/doctors/{id}/subscription")
    suspend fun patchDoctorSubscription(@retrofit2.http.Path("id") id: String, @retrofit2.http.Body body: OrgSubscriptionBody): kotlinx.serialization.json.JsonObject

    @retrofit2.http.POST("platform/reset")
    suspend fun platformReset(@retrofit2.http.Body body: ResetBody): kotlinx.serialization.json.JsonObject

    // ---- G2: flags / integrations ----
    @retrofit2.http.PUT("admin/feature-flags")
    suspend fun putFlags(@retrofit2.http.Body body: FlagsBody): kotlinx.serialization.json.JsonObject

    @retrofit2.http.POST("integrations/sms/test")
    suspend fun testSms(): OkMsg

    @retrofit2.http.POST("integrations/email/test")
    suspend fun testEmail(): OkMsg

    @retrofit2.http.POST("integrations/push/test")
    suspend fun testPush(): OkMsg

    @retrofit2.http.PUT("integrations/ai")
    suspend fun putAiModel(@retrofit2.http.Body body: AiIntegrationBody): OkMsg

    // ---- G2: cross-org clinical lists + actions ----
    @GET("platform/prescriptions")
    suspend fun prescriptions(@Query("page") page: Int, @Query("limit") limit: Int): PlatformRxPage

    @retrofit2.http.POST("prescriptions/{id}/void")
    suspend fun voidPrescription(@retrofit2.http.Path("id") id: String): kotlinx.serialization.json.JsonObject

    @retrofit2.http.POST("prescriptions/{id}/resend-sms")
    suspend fun resendPrescriptionSms(@retrofit2.http.Path("id") id: String): kotlinx.serialization.json.JsonObject

    @GET("platform/patients")
    suspend fun patients(@Query("page") page: Int, @Query("limit") limit: Int): PlatformPatientPage

    @retrofit2.http.DELETE("patients/{id}")
    suspend fun deletePatient(@retrofit2.http.Path("id") id: String): kotlinx.serialization.json.JsonObject

    @retrofit2.http.POST("patients/{id}/purge")
    suspend fun purgePatient(@retrofit2.http.Path("id") id: String): kotlinx.serialization.json.JsonObject

    // ---- G2: notifications ----
    @GET("notifications")
    suspend fun notifications(@Query("limit") limit: Int): List<AppNotification>

    @retrofit2.http.PATCH("notifications/{id}/read")
    suspend fun markNotificationRead(@retrofit2.http.Path("id") id: String): kotlinx.serialization.json.JsonObject

    @retrofit2.http.POST("notifications/read-all")
    suspend fun readAllNotifications(): kotlinx.serialization.json.JsonObject

    // ---- User management actions (web parity) ----
    @retrofit2.http.PATCH("platform/users/{id}")
    suspend fun updateUser(@retrofit2.http.Path("id") id: String, @retrofit2.http.Body body: UpdateUserBody): PlatformUser

    @retrofit2.http.POST("platform/users/{id}/reset-password")
    suspend fun resetUserPassword(@retrofit2.http.Path("id") id: String): ResetPasswordResult

    @retrofit2.http.DELETE("platform/users/{id}")
    suspend fun deleteUser(@retrofit2.http.Path("id") id: String): kotlinx.serialization.json.JsonObject
}

@kotlinx.serialization.Serializable
data class UpdateUserBody(
    val active: Boolean? = null,
    val name: String? = null,
    val phone: String? = null,
    val role: String? = null,
)

@kotlinx.serialization.Serializable
data class ResetPasswordResult(val ok: Boolean = false, val passwordPlain: String? = null)
