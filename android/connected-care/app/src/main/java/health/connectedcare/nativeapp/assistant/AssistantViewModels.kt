package health.connectedcare.nativeapp.assistant

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import health.connectedcare.nativeapp.data.assistant.AssistantDashboard
import health.connectedcare.nativeapp.data.assistant.AssistantRepository
import health.connectedcare.nativeapp.data.assistant.NewPatientBody
import health.connectedcare.nativeapp.data.doctor.Patient
import health.connectedcare.nativeapp.data.doctor.QueueState
import health.connectedcare.nativeapp.network.ApiResult
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import okhttp3.MultipartBody

// ---------- Dashboard ----------

data class AsstDashboardUiState(
    val loading: Boolean = false,
    val data: AssistantDashboard? = null,
    val error: String? = null,
)

class AssistantDashboardViewModel(private val repo: AssistantRepository) : ViewModel() {
    private val _state = MutableStateFlow(AsstDashboardUiState())
    val state: StateFlow<AsstDashboardUiState> = _state.asStateFlow()

    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.dashboard()) {
                is ApiResult.Success -> AsstDashboardUiState(data = r.data)
                is ApiResult.Error -> AsstDashboardUiState(error = r.message)
            }
        }
    }
}

// ---------- Queue ----------

data class AsstQueueUiState(
    val loading: Boolean = false,
    val chamberId: String? = null,
    val state: QueueState? = null,
    val error: String? = null,
)

class AssistantQueueViewModel(private val repo: AssistantRepository) : ViewModel() {
    private val _state = MutableStateFlow(AsstQueueUiState())
    val state: StateFlow<AsstQueueUiState> = _state.asStateFlow()
    private var pollJob: Job? = null

    fun start() {
        if (_state.value.chamberId != null) return
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            when (val c = repo.context()) {
                is ApiResult.Success -> {
                    val id = c.data.chamberId
                    if (id.isNullOrBlank()) {
                        _state.value = AsstQueueUiState(error = "No chamber assigned. Set one up in the web app.")
                    } else {
                        _state.value = _state.value.copy(chamberId = id)
                        refresh()
                        pollJob?.cancel()
                        pollJob = viewModelScope.launch {
                            while (true) { delay(5000); refresh() }
                        }
                    }
                }
                is ApiResult.Error -> _state.value = AsstQueueUiState(error = c.message)
            }
        }
    }

    fun refresh() {
        val id = _state.value.chamberId ?: return
        viewModelScope.launch {
            when (val r = repo.queueState(id)) {
                is ApiResult.Success -> _state.value = _state.value.copy(loading = false, state = r.data, error = null)
                is ApiResult.Error -> _state.value = _state.value.copy(loading = false, error = r.message)
            }
        }
    }

    fun setDiagnosis(entryId: String, dx: String) {
        viewModelScope.launch {
            when (repo.setDiagnosis(entryId, dx)) {
                is ApiResult.Success -> refresh()
                is ApiResult.Error -> {}
            }
        }
    }

    override fun onCleared() { pollJob?.cancel() }
}

// ---------- Patients / register ----------

data class AsstPatientsUiState(
    val query: String = "",
    val results: List<Patient> = emptyList(),
    val chamberId: String? = null,
    val loading: Boolean = false,
    val registering: Boolean = false,
    val message: String? = null,
    val error: String? = null,
    // Dashboard "+" quick-add flow: register/queue, then optionally upload a
    // report for the patient just created, without leaving the dialog.
    val createdPatientId: String? = null,
    val createdPatientName: String? = null,
    val uploadingReport: Boolean = false,
    val reportMessage: String? = null,
)

class AssistantPatientsViewModel(private val repo: AssistantRepository) : ViewModel() {
    private val _state = MutableStateFlow(AsstPatientsUiState())
    val state: StateFlow<AsstPatientsUiState> = _state.asStateFlow()
    private var searchJob: Job? = null

    fun start() {
        viewModelScope.launch {
            (repo.context() as? ApiResult.Success)?.let { _state.value = _state.value.copy(chamberId = it.data.chamberId) }
        }
    }

    fun search(q: String) {
        _state.value = _state.value.copy(query = q, message = null)
        searchJob?.cancel()
        if (q.isBlank()) { _state.value = _state.value.copy(results = emptyList()); return }
        searchJob = viewModelScope.launch {
            delay(250)
            _state.value = _state.value.copy(loading = true, error = null)
            when (val r = repo.searchPatients(q)) {
                is ApiResult.Success -> _state.value = _state.value.copy(loading = false, results = r.data.items)
                is ApiResult.Error -> _state.value = _state.value.copy(loading = false, error = r.message)
            }
        }
    }

    fun register(name: String, age: Int, sex: String, blood: String, phone: String, onDone: () -> Unit) {
        _state.value = _state.value.copy(registering = true, error = null, message = null)
        viewModelScope.launch {
            when (val r = repo.createPatient(NewPatientBody(name, age, sex, blood, phone))) {
                is ApiResult.Success -> {
                    val chamberId = _state.value.chamberId
                    if (!chamberId.isNullOrBlank()) {
                        val checkIn = repo.checkIn(chamberId, r.data.id, null)
                        val token = (checkIn as? ApiResult.Success)?.data?.token
                        _state.value = _state.value.copy(
                            registering = false,
                            message = "Registered ${r.data.name}" + (token?.let { " · queue token $it" } ?: ""),
                            createdPatientId = r.data.id,
                            createdPatientName = r.data.name,
                        )
                    } else {
                        _state.value = _state.value.copy(
                            registering = false,
                            message = "Registered ${r.data.name}",
                            createdPatientId = r.data.id,
                            createdPatientName = r.data.name,
                        )
                    }
                    onDone()
                }
                is ApiResult.Error -> _state.value = _state.value.copy(registering = false, error = r.message)
            }
        }
    }

    fun checkIn(patientId: String, patientName: String) {
        val chamberId = _state.value.chamberId ?: return
        viewModelScope.launch {
            when (val r = repo.checkIn(chamberId, patientId, null)) {
                is ApiResult.Success -> _state.value = _state.value.copy(message = "Checked in $patientName" + (r.data.token?.let { " · token $it" } ?: ""))
                is ApiResult.Error -> _state.value = _state.value.copy(error = r.message)
            }
        }
    }

    /** Upload a report for the patient just created by [register], without leaving the quick-add flow. */
    fun uploadReportForCreated(part: MultipartBody.Part) {
        val id = _state.value.createdPatientId ?: return
        _state.value = _state.value.copy(uploadingReport = true)
        viewModelScope.launch {
            val msg = when (repo.uploadReport(id, part)) {
                is ApiResult.Success -> "Report uploaded"
                is ApiResult.Error -> "Report upload failed"
            }
            _state.value = _state.value.copy(uploadingReport = false, reportMessage = msg)
        }
    }

    /** Reset the quick-add flow (called when the dashboard "+" dialog is dismissed). */
    fun resetQuickAdd() {
        _state.value = _state.value.copy(
            createdPatientId = null, createdPatientName = null,
            uploadingReport = false, reportMessage = null, message = null, error = null,
        )
    }
}
