package health.connectedcare.nativeapp.admin

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import health.connectedcare.nativeapp.data.admin.AdminDashboard
import health.connectedcare.nativeapp.data.admin.AdminHistoryEvent
import health.connectedcare.nativeapp.data.admin.AdminRepository
import health.connectedcare.nativeapp.data.admin.AuditEvent
import health.connectedcare.nativeapp.data.admin.StaffMember
import health.connectedcare.nativeapp.data.doctor.Patient
import health.connectedcare.nativeapp.network.ApiResult
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

// ---------- Dashboard ----------

data class AdminDashboardUiState(
    val loading: Boolean = false,
    val data: AdminDashboard? = null,
    val error: String? = null,
)

class AdminDashboardViewModel(private val repo: AdminRepository) : ViewModel() {
    private val _state = MutableStateFlow(AdminDashboardUiState())
    val state: StateFlow<AdminDashboardUiState> = _state.asStateFlow()

    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.dashboard()) {
                is ApiResult.Success -> AdminDashboardUiState(data = r.data)
                is ApiResult.Error -> AdminDashboardUiState(error = r.message)
            }
        }
    }
}

// ---------- Patients ----------

data class AdminPatientsUiState(
    val loading: Boolean = false,
    val query: String = "",
    val patients: List<Patient> = emptyList(),
    val page: Int = 1,
    val hasMore: Boolean = false,
    val error: String? = null,
)

class AdminPatientsViewModel(private val repo: AdminRepository) : ViewModel() {
    private val _state = MutableStateFlow(AdminPatientsUiState())
    val state: StateFlow<AdminPatientsUiState> = _state.asStateFlow()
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
        if (_state.value.hasMore && !_state.value.loading && _state.value.query.isBlank()) loadPage(_state.value.page + 1)
    }

    fun search(q: String) {
        _state.value = _state.value.copy(query = q)
        searchJob?.cancel()
        if (q.isBlank()) { loadPage(1); return }
        searchJob = viewModelScope.launch {
            delay(250)
            _state.value = _state.value.copy(loading = true, error = null)
            when (val r = repo.searchPatients(q)) {
                is ApiResult.Success -> _state.value = _state.value.copy(loading = false, patients = r.data.items, hasMore = false)
                is ApiResult.Error -> _state.value = _state.value.copy(loading = false, error = r.message)
            }
        }
    }
}

// ---------- Patient detail ----------

data class AdminPatientDetailUiState(
    val loading: Boolean = false,
    val patient: Patient? = null,
    val history: List<AdminHistoryEvent> = emptyList(),
    val error: String? = null,
)

class AdminPatientDetailViewModel(private val repo: AdminRepository) : ViewModel() {
    private val _state = MutableStateFlow(AdminPatientDetailUiState())
    val state: StateFlow<AdminPatientDetailUiState> = _state.asStateFlow()

    fun load(id: String) {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            when (val p = repo.patient(id)) {
                is ApiResult.Success -> _state.value = _state.value.copy(loading = false, patient = p.data)
                is ApiResult.Error -> _state.value = _state.value.copy(loading = false, error = p.message)
            }
            (repo.patientHistory(id) as? ApiResult.Success)?.let { _state.value = _state.value.copy(history = it.data) }
        }
    }
}

// ---------- Staff ----------

data class AdminStaffUiState(
    val loading: Boolean = false,
    val staff: List<StaffMember> = emptyList(),
    val error: String? = null,
)

class AdminStaffViewModel(private val repo: AdminRepository) : ViewModel() {
    private val _state = MutableStateFlow(AdminStaffUiState())
    val state: StateFlow<AdminStaffUiState> = _state.asStateFlow()

    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.staff()) {
                is ApiResult.Success -> AdminStaffUiState(staff = r.data)
                is ApiResult.Error -> AdminStaffUiState(error = r.message)
            }
        }
    }

    fun toggleActive(id: String, active: Boolean) {
        viewModelScope.launch {
            when (repo.setUserActive(id, active)) {
                is ApiResult.Success -> load()
                is ApiResult.Error -> {}
            }
        }
    }
}

// ---------- Audit ----------

data class AdminAuditUiState(
    val loading: Boolean = false,
    val events: List<AuditEvent> = emptyList(),
    val error: String? = null,
)

class AdminAuditViewModel(private val repo: AdminRepository) : ViewModel() {
    private val _state = MutableStateFlow(AdminAuditUiState())
    val state: StateFlow<AdminAuditUiState> = _state.asStateFlow()

    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.audit()) {
                is ApiResult.Success -> AdminAuditUiState(events = r.data)
                is ApiResult.Error -> AdminAuditUiState(error = r.message)
            }
        }
    }
}
