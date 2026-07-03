package health.connectedcare.nativeapp.data.admin

import health.connectedcare.nativeapp.auth.TokenStore
import health.connectedcare.nativeapp.data.doctor.Patient
import health.connectedcare.nativeapp.data.doctor.PatientPage
import health.connectedcare.nativeapp.data.doctor.PatientSearchResult
import health.connectedcare.nativeapp.network.ApiClient
import health.connectedcare.nativeapp.network.ApiResult
import health.connectedcare.nativeapp.network.apiCall

fun createAdminRepository(tokenStore: TokenStore): AdminRepository =
    AdminRepository(ApiClient.retrofit(tokenStore).create(AdminApi::class.java))

class AdminRepository(private val api: AdminApi) {
    suspend fun dashboard(): ApiResult<AdminDashboard> = apiCall { api.dashboard() }
    suspend fun patients(page: Int, limit: Int = 50): ApiResult<PatientPage> = apiCall { api.patients(page, limit) }
    suspend fun searchPatients(q: String): ApiResult<PatientSearchResult> = apiCall { api.searchPatients(q, 50) }
    suspend fun patient(id: String): ApiResult<Patient> = apiCall { api.patient(id) }
    suspend fun patientHistory(id: String): ApiResult<List<AdminHistoryEvent>> = apiCall { api.patientHistory(id) }
    suspend fun staff(): ApiResult<List<StaffMember>> = apiCall { api.staff() }
    suspend fun setUserActive(id: String, active: Boolean): ApiResult<StaffMember> = apiCall { api.setUserActive(id, SetActiveBody(active)) }
    suspend fun audit(limit: Int = 50): ApiResult<List<AuditEvent>> = apiCall { api.audit(limit) }

    // ---- F5: admin round-out ----
    suspend fun doctors(): ApiResult<List<AdminDoctor>> = apiCall { api.doctors() }
    suspend fun prescriptions(): ApiResult<AdminRxPage> = apiCall { api.prescriptions() }
    suspend fun reviews(): ApiResult<List<AdminReview>> = apiCall { api.reviews() }
    suspend fun analytics(): ApiResult<AdminAnalytics> = apiCall { api.analytics() }
    suspend fun featureFlags(): ApiResult<FeatureFlags> = apiCall { api.featureFlags() }

    // ---- G3: admin actions ----
    suspend fun createDoctor(body: CreateDoctorBody): ApiResult<Unit> = apiCall { api.createDoctor(body); Unit }
    suspend fun patchDoctor(id: String, body: PatchDoctorBody): ApiResult<Unit> = apiCall { api.patchDoctor(id, body); Unit }
    suspend fun deleteDoctor(id: String): ApiResult<Unit> = apiCall { api.deleteDoctor(id); Unit }
    suspend fun chambers(): ApiResult<List<AdminChamber>> = apiCall { api.chambers() }
    suspend fun createChamber(body: ChamberBody): ApiResult<Unit> = apiCall { api.createChamber(body); Unit }
    suspend fun patchChamber(id: String, body: ChamberBody): ApiResult<Unit> = apiCall { api.patchChamber(id, body); Unit }
    suspend fun deleteChamber(id: String): ApiResult<Unit> = apiCall { api.deleteChamber(id); Unit }
    suspend fun drugs(q: String): ApiResult<List<AdminDrug>> = apiCall { api.drugs(q, 30) }
    suspend fun createDrug(body: DrugBody): ApiResult<Unit> = apiCall { api.createDrug(body); Unit }
    suspend fun deleteDrug(id: String): ApiResult<Unit> = apiCall { api.deleteDrug(id); Unit }
    suspend fun organization(): ApiResult<AdminOrg> = apiCall { api.organization() }
    suspend fun patchOrganization(body: PatchAdminOrgBody): ApiResult<AdminOrg> = apiCall { api.patchOrganization(body) }
    suspend fun putFlags(flags: Map<String, Boolean>): ApiResult<Unit> = apiCall { api.putFlags(AdminFlagsBody(flags)); Unit }
}
