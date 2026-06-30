package health.connectedcare.app.feature.assistant

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import health.connectedcare.app.common.Async
import health.connectedcare.app.data.assistant.AssistantRepository
import health.connectedcare.app.data.auth.AuthRepository
import health.connectedcare.app.model.AssistantDashboard
import health.connectedcare.app.model.CheckInRequest
import health.connectedcare.app.model.CreatePatientRequest
import health.connectedcare.app.model.DeskInvoice
import health.connectedcare.app.model.DoctorAppointment
import health.connectedcare.app.model.MessageThread
import health.connectedcare.app.model.PatientListItem
import health.connectedcare.app.model.QueueState
import health.connectedcare.app.network.ApiResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class AssistantViewModel @Inject constructor(
    private val repo: AssistantRepository,
    private val authRepo: AuthRepository,
) : ViewModel() {

    private val _dashboard = MutableStateFlow<Async<AssistantDashboard>>(Async.Loading)
    val dashboard: StateFlow<Async<AssistantDashboard>> = _dashboard.asStateFlow()

    private val _patients = MutableStateFlow<Async<List<PatientListItem>>>(Async.Loading)
    val patients: StateFlow<Async<List<PatientListItem>>> = _patients.asStateFlow()

    private val _appointments = MutableStateFlow<Async<List<DoctorAppointment>>>(Async.Loading)
    val appointments: StateFlow<Async<List<DoctorAppointment>>> = _appointments.asStateFlow()

    private val _queueState = MutableStateFlow<Async<QueueState>>(Async.Loading)
    val queueState: StateFlow<Async<QueueState>> = _queueState.asStateFlow()

    private val _messages = MutableStateFlow<Async<List<MessageThread>>>(Async.Loading)
    val messages: StateFlow<Async<List<MessageThread>>> = _messages.asStateFlow()

    private val _billing = MutableStateFlow<Async<List<DeskInvoice>>>(Async.Loading)
    val billing: StateFlow<Async<List<DeskInvoice>>> = _billing.asStateFlow()

    val queueActionResult = MutableStateFlow<String?>(null)

    init { refreshAll() }

    fun refreshAll() {
        load(_dashboard) { repo.dashboard() }
        load(_patients) { repo.patients() }
        load(_appointments) { repo.appointments() }
        refreshQueue()
    }

    fun refreshQueue() { load(_queueState) { repo.queueState() } }
    fun loadMessages() { load(_messages) { repo.messages() } }
    fun loadBilling() { load(_billing) { repo.deskBilling() } }

    fun markPaid(id: String, onDone: () -> Unit) {
        viewModelScope.launch { repo.markPaid(id); loadBilling(); onDone() }
    }

    fun changePassword(current: String, new: String, onDone: (String?) -> Unit) {
        viewModelScope.launch { onDone(authRepo.changePassword(current, new)) }
    }

    fun createPatient(req: CreatePatientRequest, onDone: (String?) -> Unit) {
        viewModelScope.launch {
            onDone(
                when (val r = repo.createPatient(req)) {
                    is ApiResult.Success -> { load(_patients) { repo.patients() }; null }
                    is ApiResult.Failure -> r.error.message
                },
            )
        }
    }

    fun checkIn(req: CheckInRequest, onDone: (String?) -> Unit) {
        viewModelScope.launch {
            when (val r = repo.checkIn(req)) {
                is ApiResult.Success -> { refreshQueue(); onDone(null) }
                is ApiResult.Failure -> onDone(r.error.message)
            }
        }
    }

    fun callNext() {
        viewModelScope.launch {
            when (val r = repo.callNext()) {
                is ApiResult.Success -> refreshQueue()
                is ApiResult.Failure -> queueActionResult.value = r.error.message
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
