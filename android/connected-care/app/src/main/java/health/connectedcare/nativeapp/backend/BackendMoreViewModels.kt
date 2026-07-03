package health.connectedcare.nativeapp.backend

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import health.connectedcare.nativeapp.data.backend.Backup
import health.connectedcare.nativeapp.data.backend.BackendRepository
import health.connectedcare.nativeapp.data.backend.IntegrationsDto
import health.connectedcare.nativeapp.data.backend.PlanBody
import health.connectedcare.nativeapp.data.backend.PlatformBloodDonor
import health.connectedcare.nativeapp.data.backend.PlatformDoctor
import health.connectedcare.nativeapp.data.backend.PlatformPlan
import health.connectedcare.nativeapp.network.ApiResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

data class BDoctorsUi(val loading: Boolean = false, val items: List<PlatformDoctor> = emptyList(), val error: String? = null, val toast: String? = null)
class BackendDoctorsViewModel(private val repo: BackendRepository) : ViewModel() {
    private val _s = MutableStateFlow(BDoctorsUi()); val state: StateFlow<BDoctorsUi> = _s.asStateFlow()
    fun load() { _s.value = _s.value.copy(loading = true, error = null); viewModelScope.launch {
        _s.value = when (val r = repo.doctors()) { is ApiResult.Success -> _s.value.copy(loading = false, items = r.data); is ApiResult.Error -> _s.value.copy(loading = false, error = r.message) } } }
    fun setSubscriptionStatus(id: String, status: String) {
        viewModelScope.launch {
            val r = repo.patchDoctorSubscription(id, status)
            _s.value = _s.value.copy(toast = if (r is ApiResult.Success) "Subscription $status" else (r as ApiResult.Error).message)
            load()
        }
    }
    fun clearToast() { _s.value = _s.value.copy(toast = null) }
}

data class BPlansUi(val loading: Boolean = false, val items: List<PlatformPlan> = emptyList(), val error: String? = null, val toast: String? = null)
class BackendPlansViewModel(private val repo: BackendRepository) : ViewModel() {
    private val _s = MutableStateFlow(BPlansUi()); val state: StateFlow<BPlansUi> = _s.asStateFlow()
    fun load() { _s.value = _s.value.copy(loading = true, error = null); viewModelScope.launch {
        _s.value = when (val r = repo.plans()) { is ApiResult.Success -> _s.value.copy(loading = false, items = r.data); is ApiResult.Error -> _s.value.copy(loading = false, error = r.message) } } }
    fun create(name: String, price: String) {
        val p = price.toIntOrNull() ?: run { _s.value = _s.value.copy(toast = "Price must be a number"); return }
        if (name.isBlank()) { _s.value = _s.value.copy(toast = "Name required"); return }
        viewModelScope.launch {
            val r = repo.createPlan(name, p)
            _s.value = _s.value.copy(toast = if (r is ApiResult.Success) "Plan created" else (r as ApiResult.Error).message)
            load()
        }
    }
    fun update(id: String, name: String?, price: Int?) {
        viewModelScope.launch {
            val r = repo.patchPlan(id, PlanBody(name = name, priceBdt = price))
            _s.value = _s.value.copy(toast = if (r is ApiResult.Success) "Plan updated" else (r as ApiResult.Error).message)
            load()
        }
    }
    fun clearToast() { _s.value = _s.value.copy(toast = null) }
}

data class BBackupsUi(val loading: Boolean = false, val items: List<Backup> = emptyList(), val error: String? = null, val toast: String? = null)
class BackendBackupsViewModel(private val repo: BackendRepository) : ViewModel() {
    private val _s = MutableStateFlow(BBackupsUi()); val state: StateFlow<BBackupsUi> = _s.asStateFlow()
    fun load() { _s.value = _s.value.copy(loading = true, error = null); viewModelScope.launch {
        _s.value = when (val r = repo.backups()) { is ApiResult.Success -> _s.value.copy(loading = false, items = r.data); is ApiResult.Error -> _s.value.copy(loading = false, error = r.message) } } }
    fun run() {
        viewModelScope.launch {
            _s.value = _s.value.copy(toast = "Backup started…")
            val r = repo.runBackup()
            _s.value = _s.value.copy(toast = if (r is ApiResult.Success) "Backup complete" else (r as ApiResult.Error).message)
            load()
        }
    }
    fun clearToast() { _s.value = _s.value.copy(toast = null) }
}

data class BIntUi(
    val loading: Boolean = false,
    val data: IntegrationsDto? = null,
    val error: String? = null,
    val toast: String? = null,
)
class BackendIntegrationsViewModel(private val repo: BackendRepository) : ViewModel() {
    private val _s = MutableStateFlow(BIntUi()); val state: StateFlow<BIntUi> = _s.asStateFlow()
    fun load() { _s.value = _s.value.copy(loading = true, error = null); viewModelScope.launch {
        _s.value = when (val r = repo.integrations()) { is ApiResult.Success -> _s.value.copy(loading = false, data = r.data); is ApiResult.Error -> _s.value.copy(loading = false, error = r.message) } } }
    fun test(kind: String) {
        viewModelScope.launch {
            val r = when (kind) {
                "sms" -> repo.testSms(); "email" -> repo.testEmail(); else -> repo.testPush()
            }
            _s.value = _s.value.copy(toast = when (r) {
                is ApiResult.Success -> r.data.message ?: "Test sent"
                is ApiResult.Error -> r.message
            })
        }
    }
    fun saveAiModel(model: String) {
        if (model.length < 3) { _s.value = _s.value.copy(toast = "Model name too short"); return }
        viewModelScope.launch {
            val r = repo.putAiModel(model)
            _s.value = _s.value.copy(toast = when (r) { is ApiResult.Success -> "AI model saved"; is ApiResult.Error -> r.message })
            load()
        }
    }
    fun clearToast() { _s.value = _s.value.copy(toast = null) }
}

data class BBloodUi(val loading: Boolean = false, val items: List<PlatformBloodDonor> = emptyList(), val error: String? = null)
class BackendBloodViewModel(private val repo: BackendRepository) : ViewModel() {
    private val _s = MutableStateFlow(BBloodUi()); val state: StateFlow<BBloodUi> = _s.asStateFlow()
    fun load() { _s.value = _s.value.copy(loading = true, error = null); viewModelScope.launch {
        _s.value = when (val r = repo.bloodDonors()) { is ApiResult.Success -> BBloodUi(items = r.data); is ApiResult.Error -> BBloodUi(error = r.message) } } }
}

data class BFlagsUi(
    val loading: Boolean = false,
    val flags: Map<String, Boolean> = emptyMap(),
    val dirty: Boolean = false,
    val error: String? = null,
    val toast: String? = null,
)
class BackendFlagsViewModel(private val repo: BackendRepository) : ViewModel() {
    private val _s = MutableStateFlow(BFlagsUi()); val state: StateFlow<BFlagsUi> = _s.asStateFlow()
    fun load() { _s.value = _s.value.copy(loading = true, error = null); viewModelScope.launch {
        _s.value = when (val r = repo.featureFlags()) { is ApiResult.Success -> BFlagsUi(flags = r.data.flags); is ApiResult.Error -> BFlagsUi(error = r.message) } } }
    fun toggle(key: String) {
        _s.value = _s.value.copy(flags = _s.value.flags + (key to !(_s.value.flags[key] ?: false)), dirty = true)
    }
    fun save() {
        viewModelScope.launch {
            val r = repo.putFlags(_s.value.flags)
            _s.value = _s.value.copy(toast = if (r is ApiResult.Success) "Flags saved" else (r as ApiResult.Error).message, dirty = false)
        }
    }
    fun clearToast() { _s.value = _s.value.copy(toast = null) }
}
