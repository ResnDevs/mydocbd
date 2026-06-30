package health.connectedcare.app.data.doctor

import health.connectedcare.app.data.safeCall
import health.connectedcare.app.model.AiChatRequest
import health.connectedcare.app.model.AiChatResponse
import health.connectedcare.app.model.AssistantListItem
import health.connectedcare.app.model.BillingPayment
import health.connectedcare.app.model.BillingStatus
import health.connectedcare.app.model.Chamber
import health.connectedcare.app.model.DoctorAnalytics
import health.connectedcare.app.model.DoctorAppointment
import health.connectedcare.app.model.DoctorDashboard
import health.connectedcare.app.model.DoctorProfile
import health.connectedcare.app.model.Drug
import health.connectedcare.app.model.FaqResponse
import health.connectedcare.app.model.FollowUpEntry
import health.connectedcare.app.model.IssuePrescriptionRequest
import health.connectedcare.app.model.IssuePrescriptionResponse
import health.connectedcare.app.model.MessageThread
import health.connectedcare.app.model.PatientListItem
import health.connectedcare.app.model.QueueState
import health.connectedcare.app.model.TeleconsultRoom
import health.connectedcare.app.model.UploadResponse
import health.connectedcare.app.network.ApiResult
import okhttp3.MultipartBody
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class DoctorRepository @Inject constructor(
    private val api: DoctorApi,
) {
    suspend fun dashboard(): ApiResult<DoctorDashboard> = safeCall { api.dashboard() }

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

    suspend fun searchDrugs(query: String): ApiResult<List<Drug>> = safeCall { api.drugs(query) }

    suspend fun chambers(): ApiResult<List<Chamber>> = safeCall { api.chambers() }

    suspend fun queueState(chamberId: String? = null): ApiResult<QueueState> =
        safeCall { api.queueState(chamberId) }

    suspend fun callNext(chamberId: String? = null): ApiResult<Unit> =
        safeCall { api.callNext(if (chamberId != null) mapOf("chamberId" to chamberId) else emptyMap()) }

    suspend fun complete(chamberId: String? = null): ApiResult<Unit> =
        safeCall { api.complete(if (chamberId != null) mapOf("chamberId" to chamberId) else emptyMap()) }

    suspend fun skip(chamberId: String? = null): ApiResult<Unit> =
        safeCall { api.skip(if (chamberId != null) mapOf("chamberId" to chamberId) else emptyMap()) }

    suspend fun followUps(): ApiResult<List<FollowUpEntry>> = safeCall { api.followUps() }

    suspend fun analytics(): ApiResult<DoctorAnalytics> = safeCall { api.analytics() }

    suspend fun assistants(): ApiResult<List<AssistantListItem>> = safeCall { api.assistants() }

    suspend fun messages(): ApiResult<List<MessageThread>> = safeCall { api.messages() }

    suspend fun issuePrescription(body: IssuePrescriptionRequest): ApiResult<IssuePrescriptionResponse> =
        safeCall { api.issuePrescription(body) }

    suspend fun profile(): ApiResult<DoctorProfile> = safeCall { api.profile() }

    suspend fun billingStatus(): ApiResult<BillingStatus> = safeCall { api.billingStatus() }

    suspend fun billingPayments(): ApiResult<List<BillingPayment>> = safeCall { api.billingPayments() }

    suspend fun faq(): ApiResult<FaqResponse> = safeCall { api.faq() }

    suspend fun aiChat(body: AiChatRequest): ApiResult<AiChatResponse> = safeCall { api.aiChat(body) }

    suspend fun teleconsult(apptId: String): ApiResult<TeleconsultRoom> = safeCall { api.teleconsult(apptId) }

    suspend fun uploadAvatar(file: MultipartBody.Part): ApiResult<UploadResponse> = safeCall { api.uploadAvatar(file) }

    suspend fun uploadSignature(file: MultipartBody.Part): ApiResult<UploadResponse> = safeCall { api.uploadSignature(file) }
}
