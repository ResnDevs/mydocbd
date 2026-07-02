package health.connectedcare.nativeapp.backend

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import health.connectedcare.nativeapp.data.backend.BackendAudit
import health.connectedcare.nativeapp.data.backend.BackendRepository
import health.connectedcare.nativeapp.data.backend.LoginLog
import health.connectedcare.nativeapp.data.backend.PlatformOrg
import health.connectedcare.nativeapp.data.backend.PlatformOverview
import health.connectedcare.nativeapp.data.backend.PlatformPayment
import health.connectedcare.nativeapp.data.backend.PlatformUser
import health.connectedcare.nativeapp.network.ApiResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

data class OverviewUiState(val loading: Boolean = false, val data: PlatformOverview? = null, val error: String? = null)

class BackendOverviewViewModel(private val repo: BackendRepository) : ViewModel() {
    private val _state = MutableStateFlow(OverviewUiState())
    val state: StateFlow<OverviewUiState> = _state.asStateFlow()
    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.overview()) {
                is ApiResult.Success -> OverviewUiState(data = r.data)
                is ApiResult.Error -> OverviewUiState(error = r.message)
            }
        }
    }
}

data class OrgsUiState(val loading: Boolean = false, val orgs: List<PlatformOrg> = emptyList(), val error: String? = null)

class BackendOrgsViewModel(private val repo: BackendRepository) : ViewModel() {
    private val _state = MutableStateFlow(OrgsUiState())
    val state: StateFlow<OrgsUiState> = _state.asStateFlow()
    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.organizations()) {
                is ApiResult.Success -> OrgsUiState(orgs = r.data)
                is ApiResult.Error -> OrgsUiState(error = r.message)
            }
        }
    }
}

data class UsersUiState(
    val loading: Boolean = false,
    val users: List<PlatformUser> = emptyList(),
    val error: String? = null,
    val toast: String? = null,
)

class BackendUsersViewModel(private val repo: BackendRepository) : ViewModel() {
    private val _state = MutableStateFlow(UsersUiState())
    val state: StateFlow<UsersUiState> = _state.asStateFlow()
    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.users()) {
                is ApiResult.Success -> _state.value.copy(loading = false, users = r.data)
                is ApiResult.Error -> _state.value.copy(loading = false, error = r.message)
            }
        }
    }

    fun setActive(id: String, active: Boolean) {
        viewModelScope.launch {
            when (val r = repo.setUserActive(id, active)) {
                is ApiResult.Success -> { _state.value = _state.value.copy(toast = if (active) "User activated" else "User suspended"); load() }
                is ApiResult.Error -> _state.value = _state.value.copy(toast = r.message)
            }
        }
    }

    fun resetPassword(id: String) {
        viewModelScope.launch {
            when (val r = repo.resetUserPassword(id)) {
                is ApiResult.Success -> {
                    _state.value = _state.value.copy(toast = "New password: ${r.data.passwordPlain ?: "generated"}")
                    load()
                }
                is ApiResult.Error -> _state.value = _state.value.copy(toast = r.message)
            }
        }
    }

    fun delete(id: String) {
        viewModelScope.launch {
            when (val r = repo.deleteUser(id)) {
                is ApiResult.Success -> { _state.value = _state.value.copy(toast = "User deleted"); load() }
                is ApiResult.Error -> _state.value = _state.value.copy(toast = r.message)
            }
        }
    }

    fun clearToast() { _state.value = _state.value.copy(toast = null) }
}

data class PaymentsUiState(val loading: Boolean = false, val payments: List<PlatformPayment> = emptyList(), val error: String? = null)

class BackendPaymentsViewModel(private val repo: BackendRepository) : ViewModel() {
    private val _state = MutableStateFlow(PaymentsUiState())
    val state: StateFlow<PaymentsUiState> = _state.asStateFlow()
    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.payments()) {
                is ApiResult.Success -> PaymentsUiState(payments = r.data)
                is ApiResult.Error -> PaymentsUiState(error = r.message)
            }
        }
    }
}

data class LoginLogsUiState(val loading: Boolean = false, val logs: List<LoginLog> = emptyList(), val error: String? = null)

class BackendLoginLogsViewModel(private val repo: BackendRepository) : ViewModel() {
    private val _state = MutableStateFlow(LoginLogsUiState())
    val state: StateFlow<LoginLogsUiState> = _state.asStateFlow()
    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.loginLogs()) {
                is ApiResult.Success -> LoginLogsUiState(logs = r.data)
                is ApiResult.Error -> LoginLogsUiState(error = r.message)
            }
        }
    }
}

data class BackendAuditUiState(val loading: Boolean = false, val events: List<BackendAudit> = emptyList(), val error: String? = null)

class BackendAuditViewModel(private val repo: BackendRepository) : ViewModel() {
    private val _state = MutableStateFlow(BackendAuditUiState())
    val state: StateFlow<BackendAuditUiState> = _state.asStateFlow()
    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.audit()) {
                is ApiResult.Success -> BackendAuditUiState(events = r.data)
                is ApiResult.Error -> BackendAuditUiState(error = r.message)
            }
        }
    }
}
