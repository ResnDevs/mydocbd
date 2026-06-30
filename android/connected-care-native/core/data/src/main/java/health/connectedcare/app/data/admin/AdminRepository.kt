package health.connectedcare.app.data.admin

import health.connectedcare.app.data.safeCall
import health.connectedcare.app.model.AdminAnalytics
import health.connectedcare.app.model.AdminChamber
import health.connectedcare.app.model.AdminDashboard
import health.connectedcare.app.model.AdminDoctor
import health.connectedcare.app.model.AuditEntry
import health.connectedcare.app.model.Drug
import health.connectedcare.app.model.DoctorAppointment
import health.connectedcare.app.model.MessageThread
import health.connectedcare.app.model.PatientListItem
import health.connectedcare.app.model.Payment
import health.connectedcare.app.model.StaffMember
import health.connectedcare.app.network.ApiResult
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class AdminRepository @Inject constructor(
    private val api: AdminApi,
) {
    suspend fun dashboard(): ApiResult<AdminDashboard> = safeCall { api.dashboard() }

    suspend fun analytics(): ApiResult<AdminAnalytics> = safeCall { api.analytics() }

    suspend fun patients(): ApiResult<List<PatientListItem>> =
        when (val r = safeCall { api.patients() }) {
            is ApiResult.Success -> ApiResult.Success(r.data.items)
            is ApiResult.Failure -> r
        }

    suspend fun appointments(): ApiResult<List<DoctorAppointment>> =
        when (val r = safeCall { api.appointments() }) {
            is ApiResult.Success -> ApiResult.Success(r.data.items)
            is ApiResult.Failure -> r
        }

    suspend fun doctors(): ApiResult<List<AdminDoctor>> = safeCall { api.doctors() }

    suspend fun staff(): ApiResult<List<StaffMember>> = safeCall { api.staff() }

    suspend fun chambers(): ApiResult<List<AdminChamber>> = safeCall { api.chambers() }

    suspend fun drugs(): ApiResult<List<Drug>> = safeCall { api.drugs() }

    suspend fun payments(): ApiResult<List<Payment>> = safeCall { api.payments() }

    suspend fun auditLog(): ApiResult<List<AuditEntry>> = safeCall { api.auditLog() }

    suspend fun messages(): ApiResult<List<MessageThread>> = safeCall { api.messages() }
}
