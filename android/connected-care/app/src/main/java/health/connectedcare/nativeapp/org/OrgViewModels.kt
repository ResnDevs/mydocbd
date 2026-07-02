package health.connectedcare.nativeapp.org

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import health.connectedcare.nativeapp.data.org.OrgDoctor
import health.connectedcare.nativeapp.data.org.OrgOverview
import health.connectedcare.nativeapp.data.org.OrgRepository
import health.connectedcare.nativeapp.network.ApiResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

// ---------- Dashboard / Billing (both use OrgOverview) ----------

data class OrgOverviewUiState(
    val loading: Boolean = false,
    val data: OrgOverview? = null,
    val error: String? = null,
)

class OrgDashboardViewModel(private val repo: OrgRepository) : ViewModel() {
    private val _state = MutableStateFlow(OrgOverviewUiState())
    val state: StateFlow<OrgOverviewUiState> = _state.asStateFlow()

    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.overview()) {
                is ApiResult.Success -> OrgOverviewUiState(data = r.data)
                is ApiResult.Error -> OrgOverviewUiState(error = r.message)
            }
        }
    }
}

class OrgBillingViewModel(private val repo: OrgRepository) : ViewModel() {
    private val _state = MutableStateFlow(OrgOverviewUiState())
    val state: StateFlow<OrgOverviewUiState> = _state.asStateFlow()

    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.billing()) {
                is ApiResult.Success -> OrgOverviewUiState(data = r.data)
                is ApiResult.Error -> OrgOverviewUiState(error = r.message)
            }
        }
    }
}

// ---------- Doctors ----------

data class OrgDoctorsUiState(
    val loading: Boolean = false,
    val doctors: List<OrgDoctor> = emptyList(),
    val error: String? = null,
)

class OrgDoctorsViewModel(private val repo: OrgRepository) : ViewModel() {
    private val _state = MutableStateFlow(OrgDoctorsUiState())
    val state: StateFlow<OrgDoctorsUiState> = _state.asStateFlow()

    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.doctors()) {
                is ApiResult.Success -> OrgDoctorsUiState(doctors = r.data)
                is ApiResult.Error -> OrgDoctorsUiState(error = r.message)
            }
        }
    }

    fun toggleActive(id: String, active: Boolean) {
        viewModelScope.launch {
            when (repo.setActive(id, active)) {
                is ApiResult.Success -> load()
                is ApiResult.Error -> {}
            }
        }
    }
}
