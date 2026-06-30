package health.connectedcare.app.feature.doctor

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import health.connectedcare.app.common.Async
import health.connectedcare.app.data.auth.AuthRepository
import health.connectedcare.app.data.doctor.DoctorRepository
import health.connectedcare.app.model.AiChatMessage
import health.connectedcare.app.model.AiChatRequest
import health.connectedcare.app.model.AssistantListItem
import health.connectedcare.app.model.BillingPayment
import health.connectedcare.app.model.BillingStatus
import health.connectedcare.app.model.Chamber
import health.connectedcare.app.model.DoctorAnalytics
import health.connectedcare.app.model.DoctorAppointment
import health.connectedcare.app.model.DoctorDashboard
import health.connectedcare.app.model.DoctorProfile
import health.connectedcare.app.model.Drug
import health.connectedcare.app.model.FaqItem
import health.connectedcare.app.model.FaqResponse
import health.connectedcare.app.model.FollowUpEntry
import health.connectedcare.app.model.IssuePrescriptionRequest
import health.connectedcare.app.model.MessageThread
import health.connectedcare.app.model.PatientListItem
import health.connectedcare.app.model.QueueState
import health.connectedcare.app.network.ApiResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.toRequestBody
import javax.inject.Inject

@HiltViewModel
class DoctorViewModel @Inject constructor(
    private val repo: DoctorRepository,
    private val authRepo: AuthRepository,
) : ViewModel() {

    private val _dashboard = MutableStateFlow<Async<DoctorDashboard>>(Async.Loading)
    val dashboard: StateFlow<Async<DoctorDashboard>> = _dashboard.asStateFlow()

    private val _patients = MutableStateFlow<Async<List<PatientListItem>>>(Async.Loading)
    val patients: StateFlow<Async<List<PatientListItem>>> = _patients.asStateFlow()

    private val _appointments = MutableStateFlow<Async<List<DoctorAppointment>>>(Async.Loading)
    val appointments: StateFlow<Async<List<DoctorAppointment>>> = _appointments.asStateFlow()

    private val _drugs = MutableStateFlow<Async<List<Drug>>?>(null)
    val drugs: StateFlow<Async<List<Drug>>?> = _drugs.asStateFlow()

    private val _chambers = MutableStateFlow<Async<List<Chamber>>>(Async.Loading)
    val chambers: StateFlow<Async<List<Chamber>>> = _chambers.asStateFlow()

    private val _queueState = MutableStateFlow<Async<QueueState>>(Async.Loading)
    val queueState: StateFlow<Async<QueueState>> = _queueState.asStateFlow()

    private val _followUps = MutableStateFlow<Async<List<FollowUpEntry>>>(Async.Loading)
    val followUps: StateFlow<Async<List<FollowUpEntry>>> = _followUps.asStateFlow()

    private val _analytics = MutableStateFlow<Async<DoctorAnalytics>>(Async.Loading)
    val analytics: StateFlow<Async<DoctorAnalytics>> = _analytics.asStateFlow()

    private val _assistants = MutableStateFlow<Async<List<AssistantListItem>>>(Async.Loading)
    val assistants: StateFlow<Async<List<AssistantListItem>>> = _assistants.asStateFlow()

    private val _messages = MutableStateFlow<Async<List<MessageThread>>>(Async.Loading)
    val messages: StateFlow<Async<List<MessageThread>>> = _messages.asStateFlow()

    private val _profile = MutableStateFlow<Async<DoctorProfile>>(Async.Loading)
    val profile: StateFlow<Async<DoctorProfile>> = _profile.asStateFlow()

    private val _billingStatus = MutableStateFlow<Async<BillingStatus>>(Async.Loading)
    val billingStatus: StateFlow<Async<BillingStatus>> = _billingStatus.asStateFlow()

    private val _billingPayments = MutableStateFlow<Async<List<BillingPayment>>>(Async.Loading)
    val billingPayments: StateFlow<Async<List<BillingPayment>>> = _billingPayments.asStateFlow()

    private val _faq = MutableStateFlow<Async<FaqResponse>>(Async.Loading)
    val faq: StateFlow<Async<FaqResponse>> = _faq.asStateFlow()

    val queueActionResult = MutableStateFlow<String?>(null)
    val prescribeResult = MutableStateFlow<String?>(null)

    private val _chatMessages = MutableStateFlow<List<AiChatMessage>>(emptyList())
    val chatMessages: StateFlow<List<AiChatMessage>> = _chatMessages.asStateFlow()

    private val _chatBusy = MutableStateFlow(false)
    val chatBusy: StateFlow<Boolean> = _chatBusy.asStateFlow()

    private val _chatError = MutableStateFlow<String?>(null)
    val chatError: StateFlow<String?> = _chatError.asStateFlow()

    init { refreshAll() }

    fun refreshAll() {
        load(_dashboard) { repo.dashboard() }
        load(_patients) { repo.patients() }
        load(_appointments) { repo.appointments() }
        load(_chambers) { repo.chambers() }
        refreshQueueState()
    }

    fun refreshQueueState() {
        load(_queueState) { repo.queueState() }
    }

    fun loadFollowUps() { load(_followUps) { repo.followUps() } }
    fun loadAnalytics() { load(_analytics) { repo.analytics() } }
    fun loadAssistants() { load(_assistants) { repo.assistants() } }
    fun loadMessages() { load(_messages) { repo.messages() } }
    fun loadProfile() { load(_profile) { repo.profile() } }
    fun loadBilling() {
        load(_billingStatus) { repo.billingStatus() }
        load(_billingPayments) { repo.billingPayments() }
    }
    fun loadFaq() { load(_faq) { repo.faq() } }

    fun changePassword(current: String, new: String, onDone: (String?) -> Unit) {
        viewModelScope.launch { onDone(authRepo.changePassword(current, new)) }
    }

    fun callNext() {
        viewModelScope.launch {
            when (val r = repo.callNext()) {
                is ApiResult.Success -> { refreshQueueState(); load(_dashboard) { repo.dashboard() } }
                is ApiResult.Failure -> queueActionResult.value = r.error.message
            }
        }
    }

    fun complete() {
        viewModelScope.launch {
            when (val r = repo.complete()) {
                is ApiResult.Success -> { refreshQueueState(); load(_dashboard) { repo.dashboard() } }
                is ApiResult.Failure -> queueActionResult.value = r.error.message
            }
        }
    }

    fun skip() {
        viewModelScope.launch {
            when (val r = repo.skip()) {
                is ApiResult.Success -> { refreshQueueState(); load(_dashboard) { repo.dashboard() } }
                is ApiResult.Failure -> queueActionResult.value = r.error.message
            }
        }
    }

    fun issuePrescription(body: IssuePrescriptionRequest, onDone: (String?) -> Unit) {
        viewModelScope.launch {
            when (val r = repo.issuePrescription(body)) {
                is ApiResult.Success -> onDone(null)
                is ApiResult.Failure -> onDone(r.error.message)
            }
        }
    }

    fun searchDrugs(query: String) {
        if (query.trim().length < 2) {
            _drugs.value = Async.Success(emptyList())
            return
        }
        _drugs.value = Async.Loading
        viewModelScope.launch {
            _drugs.value = when (val r = repo.searchDrugs(query.trim())) {
                is ApiResult.Success -> Async.Success(r.data)
                is ApiResult.Failure -> Async.Failure(r.error.message)
            }
        }
    }

    fun sendChatMessage(text: String, patientId: String? = null) {
        val trimmed = text.trim()
        if (trimmed.isEmpty() || _chatBusy.value) return
        val history = _chatMessages.value
        _chatMessages.value = history + AiChatMessage("user", trimmed)
        _chatBusy.value = true
        _chatError.value = null
        viewModelScope.launch {
            when (val r = repo.aiChat(AiChatRequest(message = trimmed, patientId = patientId, history = history))) {
                is ApiResult.Success -> _chatMessages.value = _chatMessages.value + AiChatMessage("assistant", r.data.reply)
                is ApiResult.Failure -> _chatError.value = r.error.message
            }
            _chatBusy.value = false
        }
    }

    fun clearChat() {
        _chatMessages.value = emptyList()
        _chatError.value = null
    }

    fun joinTeleconsult(apptId: String, onResult: (url: String?, error: String?) -> Unit) {
        viewModelScope.launch {
            when (val r = repo.teleconsult(apptId)) {
                is ApiResult.Success -> onResult(r.data.joinUrl, null)
                is ApiResult.Failure -> onResult(null, r.error.message)
            }
        }
    }

    private fun filePart(name: String, bytes: ByteArray, fileName: String): MultipartBody.Part =
        MultipartBody.Part.createFormData(name, fileName, bytes.toRequestBody("image/*".toMediaTypeOrNull()))

    fun uploadAvatar(bytes: ByteArray, fileName: String, onDone: (String?) -> Unit) {
        viewModelScope.launch {
            when (val r = repo.uploadAvatar(filePart("file", bytes, fileName))) {
                is ApiResult.Success -> { onDone(null); loadProfile() }
                is ApiResult.Failure -> onDone(r.error.message)
            }
        }
    }

    fun uploadSignature(bytes: ByteArray, fileName: String, onDone: (String?) -> Unit) {
        viewModelScope.launch {
            when (val r = repo.uploadSignature(filePart("file", bytes, fileName))) {
                is ApiResult.Success -> onDone(null)
                is ApiResult.Failure -> onDone(r.error.message)
            }
        }
    }

    private fun <T> load(flow: MutableStateFlow<Async<T>>, call: suspend () -> ApiResult<T>) {
        flow.value = Async.Loading
        viewModelScope.launch {
            flow.value = when (val r = call()) {
                is ApiResult.Success -> Async.Success(r.data)
                is ApiResult.Failure -> Async.Failure(r.error.message)
            }
        }
    }
}
