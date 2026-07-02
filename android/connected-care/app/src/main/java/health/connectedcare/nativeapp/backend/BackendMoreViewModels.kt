package health.connectedcare.nativeapp.backend

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import health.connectedcare.nativeapp.data.backend.Backup
import health.connectedcare.nativeapp.data.backend.BackendRepository
import health.connectedcare.nativeapp.data.backend.IntegrationsDto
import health.connectedcare.nativeapp.data.backend.PlatformBloodDonor
import health.connectedcare.nativeapp.data.backend.PlatformDoctor
import health.connectedcare.nativeapp.data.backend.PlatformPlan
import health.connectedcare.nativeapp.network.ApiResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

data class BDoctorsUi(val loading: Boolean = false, val items: List<PlatformDoctor> = emptyList(), val error: String? = null)
class BackendDoctorsViewModel(private val repo: BackendRepository) : ViewModel() {
    private val _s = MutableStateFlow(BDoctorsUi()); val state: StateFlow<BDoctorsUi> = _s.asStateFlow()
    fun load() { _s.value = _s.value.copy(loading = true, error = null); viewModelScope.launch {
        _s.value = when (val r = repo.doctors()) { is ApiResult.Success -> BDoctorsUi(items = r.data); is ApiResult.Error -> BDoctorsUi(error = r.message) } } }
}

data class BPlansUi(val loading: Boolean = false, val items: List<PlatformPlan> = emptyList(), val error: String? = null)
class BackendPlansViewModel(private val repo: BackendRepository) : ViewModel() {
    private val _s = MutableStateFlow(BPlansUi()); val state: StateFlow<BPlansUi> = _s.asStateFlow()
    fun load() { _s.value = _s.value.copy(loading = true, error = null); viewModelScope.launch {
        _s.value = when (val r = repo.plans()) { is ApiResult.Success -> BPlansUi(items = r.data); is ApiResult.Error -> BPlansUi(error = r.message) } } }
}

data class BBackupsUi(val loading: Boolean = false, val items: List<Backup> = emptyList(), val error: String? = null)
class BackendBackupsViewModel(private val repo: BackendRepository) : ViewModel() {
    private val _s = MutableStateFlow(BBackupsUi()); val state: StateFlow<BBackupsUi> = _s.asStateFlow()
    fun load() { _s.value = _s.value.copy(loading = true, error = null); viewModelScope.launch {
        _s.value = when (val r = repo.backups()) { is ApiResult.Success -> BBackupsUi(items = r.data); is ApiResult.Error -> BBackupsUi(error = r.message) } } }
}

data class BIntUi(val loading: Boolean = false, val data: IntegrationsDto? = null, val error: String? = null)
class BackendIntegrationsViewModel(private val repo: BackendRepository) : ViewModel() {
    private val _s = MutableStateFlow(BIntUi()); val state: StateFlow<BIntUi> = _s.asStateFlow()
    fun load() { _s.value = _s.value.copy(loading = true, error = null); viewModelScope.launch {
        _s.value = when (val r = repo.integrations()) { is ApiResult.Success -> BIntUi(data = r.data); is ApiResult.Error -> BIntUi(error = r.message) } } }
}

data class BBloodUi(val loading: Boolean = false, val items: List<PlatformBloodDonor> = emptyList(), val error: String? = null)
class BackendBloodViewModel(private val repo: BackendRepository) : ViewModel() {
    private val _s = MutableStateFlow(BBloodUi()); val state: StateFlow<BBloodUi> = _s.asStateFlow()
    fun load() { _s.value = _s.value.copy(loading = true, error = null); viewModelScope.launch {
        _s.value = when (val r = repo.bloodDonors()) { is ApiResult.Success -> BBloodUi(items = r.data); is ApiResult.Error -> BBloodUi(error = r.message) } } }
}

data class BFlagsUi(val loading: Boolean = false, val flags: Map<String, Boolean> = emptyMap(), val error: String? = null)
class BackendFlagsViewModel(private val repo: BackendRepository) : ViewModel() {
    private val _s = MutableStateFlow(BFlagsUi()); val state: StateFlow<BFlagsUi> = _s.asStateFlow()
    fun load() { _s.value = _s.value.copy(loading = true, error = null); viewModelScope.launch {
        _s.value = when (val r = repo.featureFlags()) { is ApiResult.Success -> BFlagsUi(flags = r.data.flags); is ApiResult.Error -> BFlagsUi(error = r.message) } } }
}
