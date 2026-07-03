package health.connectedcare.nativeapp.data.backend

import health.connectedcare.nativeapp.auth.TokenStore
import health.connectedcare.nativeapp.network.ApiClient
import health.connectedcare.nativeapp.network.ApiResult
import health.connectedcare.nativeapp.network.apiCall

fun createBackendRepository(tokenStore: TokenStore): BackendRepository =
    BackendRepository(ApiClient.retrofit(tokenStore).create(BackendApi::class.java))

class BackendRepository(private val api: BackendApi) {
    suspend fun overview(): ApiResult<PlatformOverview> = apiCall { api.overview() }
    suspend fun organizations(): ApiResult<List<PlatformOrg>> = apiCall { api.organizations() }
    suspend fun users(): ApiResult<List<PlatformUser>> = apiCall { api.users() }
    suspend fun payments(): ApiResult<List<PlatformPayment>> = apiCall { api.payments() }
    suspend fun loginLogs(limit: Int = 100): ApiResult<List<LoginLog>> = apiCall { api.loginLogs(limit) }
    suspend fun audit(limit: Int = 50): ApiResult<List<BackendAudit>> = apiCall { api.audit(limit) }

    // ---- F6: backend all-access ----
    suspend fun doctors(): ApiResult<List<PlatformDoctor>> = apiCall { api.doctors() }
    suspend fun plans(): ApiResult<List<PlatformPlan>> = apiCall { api.plans() }
    suspend fun backups(): ApiResult<List<Backup>> = apiCall { api.backups() }
    suspend fun integrations(): ApiResult<IntegrationsDto> = apiCall { api.integrations() }
    suspend fun bloodDonors(): ApiResult<List<PlatformBloodDonor>> = apiCall { api.bloodDonors() }
    suspend fun featureFlags(): ApiResult<PlatformFlags> = apiCall { api.featureFlags() }

    // ---- G2: backend console actions ----
    suspend fun createOrg(body: CreateOrgBody): ApiResult<Unit> = apiCall { api.createOrg(body); Unit }
    suspend fun patchOrg(id: String, body: PatchOrgBody): ApiResult<Unit> = apiCall { api.patchOrg(id, body); Unit }
    suspend fun patchOrgSubscription(id: String, body: OrgSubscriptionBody): ApiResult<Unit> = apiCall { api.patchOrgSubscription(id, body); Unit }
    suspend fun deleteOrg(id: String): ApiResult<Unit> = apiCall { api.deleteOrg(id); Unit }
    suspend fun createPlan(name: String, priceBdt: Int): ApiResult<Unit> = apiCall { api.createPlan(PlanBody(name, priceBdt)); Unit }
    suspend fun patchPlan(id: String, body: PlanBody): ApiResult<Unit> = apiCall { api.patchPlan(id, body); Unit }
    suspend fun createStaff(body: CreateStaffBody): ApiResult<Unit> = apiCall { api.createStaff(body); Unit }
    suspend fun broadcast(body: BroadcastBody): ApiResult<Unit> = apiCall { api.broadcast(body); Unit }
    suspend fun smsTemplates(): ApiResult<List<SmsTemplate>> = apiCall { api.smsTemplates() }
    suspend fun putSmsTemplate(key: String, body: String): ApiResult<Unit> = apiCall { api.putSmsTemplate(key, SmsTemplateBody(body)); Unit }
    suspend fun refundPayment(id: String): ApiResult<Unit> = apiCall { api.refundPayment(id); Unit }
    suspend fun runBackup(): ApiResult<Unit> = apiCall { api.runBackup(); Unit }
    suspend fun patchDoctorSubscription(id: String, status: String): ApiResult<Unit> = apiCall { api.patchDoctorSubscription(id, OrgSubscriptionBody(status = status)); Unit }
    suspend fun platformReset(confirm: String): ApiResult<Unit> = apiCall { api.platformReset(ResetBody(confirm)); Unit }
    suspend fun putFlags(flags: Map<String, Boolean>): ApiResult<Unit> = apiCall { api.putFlags(FlagsBody(flags)); Unit }
    suspend fun testSms(): ApiResult<OkMsg> = apiCall { api.testSms() }
    suspend fun testEmail(): ApiResult<OkMsg> = apiCall { api.testEmail() }
    suspend fun testPush(): ApiResult<OkMsg> = apiCall { api.testPush() }
    suspend fun putAiModel(model: String): ApiResult<OkMsg> = apiCall { api.putAiModel(AiIntegrationBody(model)) }
    suspend fun prescriptions(): ApiResult<PlatformRxPage> = apiCall { api.prescriptions() }
    suspend fun voidPrescription(id: String): ApiResult<Unit> = apiCall { api.voidPrescription(id); Unit }
    suspend fun resendPrescriptionSms(id: String): ApiResult<Unit> = apiCall { api.resendPrescriptionSms(id); Unit }
    suspend fun patients(): ApiResult<PlatformPatientPage> = apiCall { api.patients() }
    suspend fun deletePatient(id: String): ApiResult<Unit> = apiCall { api.deletePatient(id); Unit }
    suspend fun purgePatient(id: String): ApiResult<Unit> = apiCall { api.purgePatient(id); Unit }
    suspend fun notifications(): ApiResult<List<AppNotification>> = apiCall { api.notifications() }
    suspend fun markNotificationRead(id: String): ApiResult<Unit> = apiCall { api.markNotificationRead(id); Unit }
    suspend fun readAllNotifications(): ApiResult<Unit> = apiCall { api.readAllNotifications(); Unit }

    // ---- User management actions ----
    suspend fun setUserActive(id: String, active: Boolean): ApiResult<PlatformUser> =
        apiCall { api.updateUser(id, UpdateUserBody(active = active)) }
    suspend fun resetUserPassword(id: String): ApiResult<ResetPasswordResult> =
        apiCall { api.resetUserPassword(id) }
    suspend fun deleteUser(id: String): ApiResult<Unit> = apiCall { api.deleteUser(id); Unit }
}
