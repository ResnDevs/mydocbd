package health.connectedcare.nativeapp.admin

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import health.connectedcare.nativeapp.data.admin.AdminAnalytics
import health.connectedcare.nativeapp.data.admin.AdminDoctor
import health.connectedcare.nativeapp.data.admin.AdminRepository
import health.connectedcare.nativeapp.data.admin.AdminReview
import health.connectedcare.nativeapp.data.admin.AdminRx
import health.connectedcare.nativeapp.network.ApiResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

data class AdminDoctorsUi(val loading: Boolean = false, val items: List<AdminDoctor> = emptyList(), val error: String? = null, val toast: String? = null)
class AdminDoctorsViewModel(private val repo: AdminRepository) : ViewModel() {
    private val _s = MutableStateFlow(AdminDoctorsUi()); val state: StateFlow<AdminDoctorsUi> = _s.asStateFlow()
    fun load() { _s.value = _s.value.copy(loading = true, error = null); viewModelScope.launch {
        _s.value = when (val r = repo.doctors()) { is ApiResult.Success -> _s.value.copy(loading = false, items = r.data); is ApiResult.Error -> _s.value.copy(loading = false, error = r.message) } } }

    fun create(name: String, phone: String, password: String, specialty: String, bmdc: String) {
        if (name.length < 2 || phone.length < 10 || password.length < 6 || specialty.length < 2 || bmdc.isBlank()) {
            _s.value = _s.value.copy(toast = "All fields required (password 6+)"); return
        }
        viewModelScope.launch {
            val r = repo.createDoctor(health.connectedcare.nativeapp.data.admin.CreateDoctorBody(name, phone, password, specialty, bmdc))
            _s.value = _s.value.copy(toast = if (r is ApiResult.Success) "Doctor added" else (r as ApiResult.Error).message)
            load()
        }
    }

    fun setActive(id: String, active: Boolean) {
        viewModelScope.launch {
            val r = repo.patchDoctor(id, health.connectedcare.nativeapp.data.admin.PatchDoctorBody(active = active))
            _s.value = _s.value.copy(toast = if (r is ApiResult.Success) (if (active) "Doctor activated" else "Doctor suspended") else (r as ApiResult.Error).message)
            load()
        }
    }

    fun delete(id: String) {
        viewModelScope.launch {
            val r = repo.deleteDoctor(id)
            _s.value = _s.value.copy(toast = if (r is ApiResult.Success) "Doctor deleted" else (r as ApiResult.Error).message)
            load()
        }
    }

    fun clearToast() { _s.value = _s.value.copy(toast = null) }
}

data class AdminRxUi(val loading: Boolean = false, val items: List<AdminRx> = emptyList(), val error: String? = null)
class AdminPrescriptionsViewModel(private val repo: AdminRepository) : ViewModel() {
    private val _s = MutableStateFlow(AdminRxUi()); val state: StateFlow<AdminRxUi> = _s.asStateFlow()
    fun load() { _s.value = _s.value.copy(loading = true, error = null); viewModelScope.launch {
        _s.value = when (val r = repo.prescriptions()) { is ApiResult.Success -> AdminRxUi(items = r.data.items); is ApiResult.Error -> AdminRxUi(error = r.message) } } }
}

data class AdminReviewsUi(val loading: Boolean = false, val items: List<AdminReview> = emptyList(), val error: String? = null)
class AdminReviewsViewModel(private val repo: AdminRepository) : ViewModel() {
    private val _s = MutableStateFlow(AdminReviewsUi()); val state: StateFlow<AdminReviewsUi> = _s.asStateFlow()
    fun load() { _s.value = _s.value.copy(loading = true, error = null); viewModelScope.launch {
        _s.value = when (val r = repo.reviews()) { is ApiResult.Success -> AdminReviewsUi(items = r.data); is ApiResult.Error -> AdminReviewsUi(error = r.message) } } }
}

data class AdminAnalyticsUi(val loading: Boolean = false, val data: AdminAnalytics? = null, val error: String? = null)
class AdminAnalyticsViewModel(private val repo: AdminRepository) : ViewModel() {
    private val _s = MutableStateFlow(AdminAnalyticsUi()); val state: StateFlow<AdminAnalyticsUi> = _s.asStateFlow()
    fun load() { _s.value = _s.value.copy(loading = true, error = null); viewModelScope.launch {
        _s.value = when (val r = repo.analytics()) { is ApiResult.Success -> AdminAnalyticsUi(data = r.data); is ApiResult.Error -> AdminAnalyticsUi(error = r.message) } } }
}

data class AdminFlagsUi(val loading: Boolean = false, val flags: Map<String, Boolean> = emptyMap(), val dirty: Boolean = false, val error: String? = null, val toast: String? = null)
class AdminFlagsViewModel(private val repo: AdminRepository) : ViewModel() {
    private val _s = MutableStateFlow(AdminFlagsUi()); val state: StateFlow<AdminFlagsUi> = _s.asStateFlow()
    fun load() { _s.value = _s.value.copy(loading = true, error = null); viewModelScope.launch {
        _s.value = when (val r = repo.featureFlags()) { is ApiResult.Success -> AdminFlagsUi(flags = r.data.flags); is ApiResult.Error -> AdminFlagsUi(error = r.message) } } }
    fun toggle(key: String) { _s.value = _s.value.copy(flags = _s.value.flags + (key to !(_s.value.flags[key] ?: false)), dirty = true) }
    fun save() { viewModelScope.launch {
        val r = repo.putFlags(_s.value.flags)
        _s.value = _s.value.copy(toast = if (r is ApiResult.Success) "Flags saved" else (r as ApiResult.Error).message, dirty = false) } }
    fun clearToast() { _s.value = _s.value.copy(toast = null) }
}
