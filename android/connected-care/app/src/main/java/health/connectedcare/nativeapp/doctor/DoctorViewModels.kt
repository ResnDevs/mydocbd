package health.connectedcare.nativeapp.doctor

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import health.connectedcare.nativeapp.data.doctor.Appointment
import health.connectedcare.nativeapp.data.doctor.AppointmentRequest
import health.connectedcare.nativeapp.data.doctor.Chamber
import health.connectedcare.nativeapp.data.doctor.DoctorDashboard
import health.connectedcare.nativeapp.data.doctor.DoctorRepository
import health.connectedcare.nativeapp.data.doctor.Drug
import health.connectedcare.nativeapp.data.doctor.HistoryEvent
import health.connectedcare.nativeapp.data.assistant.NewPatientBody
import health.connectedcare.nativeapp.data.doctor.IssuePrescriptionBody
import health.connectedcare.nativeapp.data.doctor.Patient
import health.connectedcare.nativeapp.data.doctor.PrescriptionLine
import health.connectedcare.nativeapp.data.doctor.QueueState
import health.connectedcare.nativeapp.data.doctor.RecordVitalsBody
import health.connectedcare.nativeapp.data.doctor.VitalsHistory
import health.connectedcare.nativeapp.network.ApiResult
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

// ---------- Dashboard ----------

data class DashboardUiState(
    val loading: Boolean = false,
    val data: DoctorDashboard? = null,
    val error: String? = null,
)

class DashboardViewModel(private val repo: DoctorRepository) : ViewModel() {
    private val _state = MutableStateFlow(DashboardUiState())
    val state: StateFlow<DashboardUiState> = _state.asStateFlow()

    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.dashboard()) {
                is ApiResult.Success -> DashboardUiState(data = r.data)
                is ApiResult.Error -> DashboardUiState(error = r.message)
            }
        }
    }
}

// ---------- Queue ----------

data class QueueUiState(
    val loading: Boolean = false,
    val chamberId: String? = null,
    val state: QueueState? = null,
    val error: String? = null,
)

class QueueViewModel(private val repo: DoctorRepository) : ViewModel() {
    private val _state = MutableStateFlow(QueueUiState())
    val state: StateFlow<QueueUiState> = _state.asStateFlow()
    private var pollJob: Job? = null

    /** Resolves the doctor's first chamber, then loads + starts a 5s poll. */
    fun start() {
        if (_state.value.chamberId != null) return
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            when (val c = repo.chambers()) {
                is ApiResult.Success -> {
                    val id = c.data.firstOrNull()?.id
                    if (id == null) {
                        _state.value = QueueUiState(error = "No chamber configured for this doctor.")
                    } else {
                        _state.value = _state.value.copy(chamberId = id)
                        refresh()
                        startPolling()
                    }
                }
                is ApiResult.Error -> _state.value = QueueUiState(error = c.message)
            }
        }
    }

    private fun startPolling() {
        pollJob?.cancel()
        pollJob = viewModelScope.launch {
            while (true) {
                delay(5000)
                refresh()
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

    fun callNext() = act { repo.callNext(it) }
    fun complete() = act { repo.complete(it) }
    fun skip() = act { repo.skip(it) }

    private fun act(block: suspend (String) -> ApiResult<*>) {
        val id = _state.value.chamberId ?: return
        _state.value = _state.value.copy(loading = true)
        viewModelScope.launch {
            when (val r = block(id)) {
                is ApiResult.Error -> _state.value = _state.value.copy(loading = false, error = r.message)
                else -> refresh()
            }
        }
    }

    override fun onCleared() {
        pollJob?.cancel()
    }
}

// ---------- Patients ----------

data class PatientsUiState(
    val loading: Boolean = false,
    val query: String = "",
    val patients: List<Patient> = emptyList(),
    val page: Int = 1,
    val hasMore: Boolean = false,
    val error: String? = null,
    // Inline "register new patient" (for doctors without an assistant).
    val showRegisterDialog: Boolean = false,
    val registering: Boolean = false,
    val registerError: String? = null,
)

class PatientsViewModel(private val repo: DoctorRepository) : ViewModel() {
    private val _state = MutableStateFlow(PatientsUiState())
    val state: StateFlow<PatientsUiState> = _state.asStateFlow()
    private var searchJob: Job? = null

    fun loadFirst() {
        if (_state.value.patients.isNotEmpty()) return
        loadPage(1)
    }

    private fun loadPage(page: Int) {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            when (val r = repo.patients(page)) {
                is ApiResult.Success -> _state.value = _state.value.copy(
                    loading = false,
                    patients = if (page == 1) r.data.items else _state.value.patients + r.data.items,
                    page = r.data.page,
                    hasMore = r.data.hasMore,
                )
                is ApiResult.Error -> _state.value = _state.value.copy(loading = false, error = r.message)
            }
        }
    }

    fun loadNextPage() {
        if (_state.value.hasMore && !_state.value.loading && _state.value.query.isBlank()) {
            loadPage(_state.value.page + 1)
        }
    }

    fun search(q: String) {
        _state.value = _state.value.copy(query = q)
        searchJob?.cancel()
        if (q.isBlank()) {
            loadPage(1)
            return
        }
        searchJob = viewModelScope.launch {
            delay(250)
            _state.value = _state.value.copy(loading = true, error = null)
            when (val r = repo.searchPatients(q)) {
                is ApiResult.Success -> _state.value = _state.value.copy(loading = false, patients = r.data.items, hasMore = false)
                is ApiResult.Error -> _state.value = _state.value.copy(loading = false, error = r.message)
            }
        }
    }

    fun openRegisterDialog() {
        _state.value = _state.value.copy(showRegisterDialog = true, registerError = null)
    }

    fun closeRegisterDialog() {
        _state.value = _state.value.copy(showRegisterDialog = false, registerError = null)
    }

    /** Doctor without an assistant registers the patient themselves, then jumps straight to prescribing. */
    fun registerPatient(name: String, age: String, sex: String, blood: String, phone: String, onCreated: (String) -> Unit) {
        if (name.isBlank() || age.toIntOrNull() == null || sex.isBlank() || blood.isBlank() || phone.isBlank()) {
            _state.value = _state.value.copy(registerError = "Fill in name, age, sex, blood group and phone")
            return
        }
        _state.value = _state.value.copy(registering = true, registerError = null)
        viewModelScope.launch {
            when (val r = repo.createPatient(NewPatientBody(name = name, age = age.toInt(), sex = sex, blood = blood, phone = phone))) {
                is ApiResult.Success -> {
                    _state.value = _state.value.copy(registering = false, showRegisterDialog = false, patients = listOf(r.data) + _state.value.patients)
                    onCreated(r.data.id)
                }
                is ApiResult.Error -> _state.value = _state.value.copy(registering = false, registerError = r.message)
            }
        }
    }
}

// ---------- Patient detail ----------

data class PatientDetailUiState(
    val loading: Boolean = false,
    val patient: Patient? = null,
    val vitals: VitalsHistory? = null,
    val history: List<HistoryEvent> = emptyList(),
    val error: String? = null,
    val recording: Boolean = false,
)

class PatientDetailViewModel(private val repo: DoctorRepository) : ViewModel() {
    private val _state = MutableStateFlow(PatientDetailUiState())
    val state: StateFlow<PatientDetailUiState> = _state.asStateFlow()

    fun load(id: String) {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            when (val p = repo.patient(id)) {
                is ApiResult.Success -> _state.value = _state.value.copy(loading = false, patient = p.data)
                is ApiResult.Error -> _state.value = _state.value.copy(loading = false, error = p.message)
            }
            (repo.vitalsHistory(id) as? ApiResult.Success)?.let { _state.value = _state.value.copy(vitals = it.data) }
            (repo.patientHistory(id) as? ApiResult.Success)?.let { _state.value = _state.value.copy(history = it.data) }
        }
    }

    fun recordVitals(id: String, body: RecordVitalsBody, onDone: () -> Unit) {
        _state.value = _state.value.copy(recording = true)
        viewModelScope.launch {
            when (repo.recordVitals(id, body)) {
                is ApiResult.Success -> {
                    (repo.vitalsHistory(id) as? ApiResult.Success)?.let { _state.value = _state.value.copy(vitals = it.data) }
                    _state.value = _state.value.copy(recording = false)
                    onDone()
                }
                is ApiResult.Error -> _state.value = _state.value.copy(recording = false)
            }
        }
    }
}

// ---------- Prescribe ----------

data class PrescribeUiState(
    val dx: String = "",
    val drugQuery: String = "",
    val results: List<Drug> = emptyList(),
    val lines: List<PrescriptionLine> = emptyList(),
    val issuing: Boolean = false,
    val issuedShareUrl: String? = null,
    val error: String? = null,
)

class PrescribeViewModel(private val repo: DoctorRepository) : ViewModel() {
    private val _state = MutableStateFlow(PrescribeUiState())
    val state: StateFlow<PrescribeUiState> = _state.asStateFlow()
    private var searchJob: Job? = null

    fun setDx(v: String) { _state.value = _state.value.copy(dx = v) }

    fun searchDrugs(q: String) {
        _state.value = _state.value.copy(drugQuery = q)
        searchJob?.cancel()
        if (q.isBlank()) { _state.value = _state.value.copy(results = emptyList()); return }
        searchJob = viewModelScope.launch {
            delay(250)
            (repo.drugs(q) as? ApiResult.Success)?.let { _state.value = _state.value.copy(results = it.data) }
        }
    }

    fun addLine(drug: Drug) {
        val line = PrescriptionLine(name = drug.name, generic = drug.generic, dose = drug.strength, duration = "")
        _state.value = _state.value.copy(lines = _state.value.lines + line, drugQuery = "", results = emptyList())
    }

    fun removeLine(index: Int) {
        _state.value = _state.value.copy(lines = _state.value.lines.filterIndexed { i, _ -> i != index })
    }

    fun issue(patientId: String) {
        _state.value = _state.value.copy(issuing = true, error = null)
        viewModelScope.launch {
            val body = IssuePrescriptionBody(
                patientId = patientId,
                dx = _state.value.dx.ifBlank { null },
                lines = _state.value.lines,
            )
            when (val r = repo.issuePrescription(body)) {
                is ApiResult.Success -> _state.value = _state.value.copy(issuing = false, issuedShareUrl = r.data.shareUrl ?: "issued")
                is ApiResult.Error -> _state.value = _state.value.copy(issuing = false, error = r.message)
            }
        }
    }
}

// ---------- Appointments ----------

data class AppointmentsUiState(
    val loading: Boolean = false,
    val appointments: List<Appointment> = emptyList(),
    val requests: List<AppointmentRequest> = emptyList(),
    val error: String? = null,
)

class AppointmentsViewModel(private val repo: DoctorRepository) : ViewModel() {
    private val _state = MutableStateFlow(AppointmentsUiState())
    val state: StateFlow<AppointmentsUiState> = _state.asStateFlow()

    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            (repo.appointments() as? ApiResult.Success)?.let { _state.value = _state.value.copy(appointments = it.data.items) }
            when (val req = repo.appointmentRequests()) {
                is ApiResult.Success -> _state.value = _state.value.copy(loading = false, requests = req.data)
                is ApiResult.Error -> _state.value = _state.value.copy(loading = false, error = req.message)
            }
        }
    }

    fun approve(id: String) {
        viewModelScope.launch {
            when (repo.approveRequest(id)) {
                is ApiResult.Success -> _state.value = _state.value.copy(
                    requests = _state.value.requests.filterNot { it.id == id },
                )
                is ApiResult.Error -> {}
            }
            load()
        }
    }
}
