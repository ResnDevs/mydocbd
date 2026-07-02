package health.connectedcare.nativeapp.assistant

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import health.connectedcare.nativeapp.data.assistant.AssistantRepository
import health.connectedcare.nativeapp.data.assistant.NewPatientBody
import health.connectedcare.nativeapp.data.assistant.Report
import health.connectedcare.nativeapp.data.doctor.Appointment
import health.connectedcare.nativeapp.data.doctor.ChatMessage
import health.connectedcare.nativeapp.data.doctor.InboxThread
import health.connectedcare.nativeapp.data.doctor.Patient
import health.connectedcare.nativeapp.network.ApiResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import okhttp3.MultipartBody

// ---------- Register patient ----------
data class RegisterUiState(val saving: Boolean = false, val result: String? = null, val error: String? = null)

class RegisterPatientViewModel(private val repo: AssistantRepository) : ViewModel() {
    private val _state = MutableStateFlow(RegisterUiState())
    val state: StateFlow<RegisterUiState> = _state.asStateFlow()

    fun register(name: String, age: String, sex: String, blood: String, phone: String) {
        if (name.isBlank() || phone.isBlank()) {
            _state.value = RegisterUiState(error = "Name and phone are required")
            return
        }
        _state.value = RegisterUiState(saving = true)
        viewModelScope.launch {
            val body = NewPatientBody(name, age.toIntOrNull() ?: 0, sex.ifBlank { "M" }, blood.ifBlank { "" }, phone)
            _state.value = when (val r = repo.createPatient(body)) {
                is ApiResult.Success -> RegisterUiState(result = "Registered ${r.data.name}")
                is ApiResult.Error -> RegisterUiState(error = r.message)
            }
        }
    }

    fun clear() { _state.value = RegisterUiState() }
}

// ---------- Appointments ----------
data class AsstApptUiState(val loading: Boolean = false, val items: List<Appointment> = emptyList(), val error: String? = null)

class AssistantAppointmentsViewModel(private val repo: AssistantRepository) : ViewModel() {
    private val _state = MutableStateFlow(AsstApptUiState())
    val state: StateFlow<AsstApptUiState> = _state.asStateFlow()
    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.appointments()) {
                is ApiResult.Success -> AsstApptUiState(items = r.data.items)
                is ApiResult.Error -> AsstApptUiState(error = r.message)
            }
        }
    }
}

// ---------- Messages ----------
data class AsstMsgUiState(
    val loading: Boolean = false,
    val inbox: List<InboxThread> = emptyList(),
    val openId: String? = null,
    val openName: String? = null,
    val thread: List<ChatMessage> = emptyList(),
    val error: String? = null,
)

class AssistantMessagesViewModel(private val repo: AssistantRepository) : ViewModel() {
    private val _state = MutableStateFlow(AsstMsgUiState())
    val state: StateFlow<AsstMsgUiState> = _state.asStateFlow()
    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.inbox()) {
                is ApiResult.Success -> _state.value.copy(loading = false, inbox = r.data)
                is ApiResult.Error -> _state.value.copy(loading = false, error = r.message)
            }
        }
    }
    fun open(id: String, name: String) {
        _state.value = _state.value.copy(openId = id, openName = name, thread = emptyList())
        viewModelScope.launch {
            when (val r = repo.patientMessages(id)) {
                is ApiResult.Success -> _state.value = _state.value.copy(thread = r.data)
                is ApiResult.Error -> _state.value = _state.value.copy(error = r.message)
            }
        }
    }
    fun back() { _state.value = _state.value.copy(openId = null, openName = null, thread = emptyList()) }
    fun send(text: String) {
        val id = _state.value.openId ?: return
        if (text.isBlank()) return
        viewModelScope.launch {
            repo.sendMessage(id, text)
            open(id, _state.value.openName ?: "")
        }
    }
}

// ---------- Upload reports ----------
data class ReportsUiState(
    val query: String = "",
    val results: List<Patient> = emptyList(),
    val selected: Patient? = null,
    val reports: List<Report> = emptyList(),
    val toast: String? = null,
    val loading: Boolean = false,
    val error: String? = null,
)

class AssistantReportsViewModel(private val repo: AssistantRepository) : ViewModel() {
    private val _state = MutableStateFlow(ReportsUiState())
    val state: StateFlow<ReportsUiState> = _state.asStateFlow()

    fun onQuery(q: String) {
        _state.value = _state.value.copy(query = q)
        if (q.length < 2) return
        viewModelScope.launch {
            when (val r = repo.searchPatients(q)) {
                is ApiResult.Success -> _state.value = _state.value.copy(results = r.data.items)
                is ApiResult.Error -> _state.value = _state.value.copy(error = r.message)
            }
        }
    }

    fun select(p: Patient) {
        _state.value = _state.value.copy(selected = p, results = emptyList(), reports = emptyList(), loading = true)
        viewModelScope.launch {
            when (val r = repo.patientReports(p.id)) {
                is ApiResult.Success -> _state.value = _state.value.copy(loading = false, reports = r.data)
                is ApiResult.Error -> _state.value = _state.value.copy(loading = false, error = r.message)
            }
        }
    }

    fun upload(part: MultipartBody.Part) {
        val id = _state.value.selected?.id ?: return
        viewModelScope.launch {
            val msg = when (repo.uploadReport(id, part)) {
                is ApiResult.Success -> "Uploaded"
                is ApiResult.Error -> "Upload failed"
            }
            _state.value = _state.value.copy(toast = msg)
            _state.value.selected?.let { select(it) }
        }
    }

    fun clearToast() { _state.value = _state.value.copy(toast = null) }
}
