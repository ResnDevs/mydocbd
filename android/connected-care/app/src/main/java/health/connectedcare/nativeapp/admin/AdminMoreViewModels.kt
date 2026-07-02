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

data class AdminDoctorsUi(val loading: Boolean = false, val items: List<AdminDoctor> = emptyList(), val error: String? = null)
class AdminDoctorsViewModel(private val repo: AdminRepository) : ViewModel() {
    private val _s = MutableStateFlow(AdminDoctorsUi()); val state: StateFlow<AdminDoctorsUi> = _s.asStateFlow()
    fun load() { _s.value = _s.value.copy(loading = true, error = null); viewModelScope.launch {
        _s.value = when (val r = repo.doctors()) { is ApiResult.Success -> AdminDoctorsUi(items = r.data); is ApiResult.Error -> AdminDoctorsUi(error = r.message) } } }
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

data class AdminFlagsUi(val loading: Boolean = false, val flags: Map<String, Boolean> = emptyMap(), val error: String? = null)
class AdminFlagsViewModel(private val repo: AdminRepository) : ViewModel() {
    private val _s = MutableStateFlow(AdminFlagsUi()); val state: StateFlow<AdminFlagsUi> = _s.asStateFlow()
    fun load() { _s.value = _s.value.copy(loading = true, error = null); viewModelScope.launch {
        _s.value = when (val r = repo.featureFlags()) { is ApiResult.Success -> AdminFlagsUi(flags = r.data.flags); is ApiResult.Error -> AdminFlagsUi(error = r.message) } } }
}
