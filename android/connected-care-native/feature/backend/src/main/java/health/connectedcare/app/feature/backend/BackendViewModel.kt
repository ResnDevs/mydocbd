package health.connectedcare.app.feature.backend

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import health.connectedcare.app.common.Async
import health.connectedcare.app.data.backend.BackendRepository
import health.connectedcare.app.model.AuditEntry
import health.connectedcare.app.model.FeatureFlag
import health.connectedcare.app.model.HealthStatus
import health.connectedcare.app.model.LoginLog
import health.connectedcare.app.model.PlatformOrg
import health.connectedcare.app.model.PlatformOverview
import health.connectedcare.app.model.PlatformPayment
import health.connectedcare.app.model.PlatformSubscription
import health.connectedcare.app.model.PlatformUser
import health.connectedcare.app.network.ApiResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class BackendViewModel @Inject constructor(
    private val repo: BackendRepository,
) : ViewModel() {

    private val _overview = MutableStateFlow<Async<PlatformOverview>>(Async.Loading)
    val overview: StateFlow<Async<PlatformOverview>> = _overview.asStateFlow()

    private val _users = MutableStateFlow<Async<List<PlatformUser>>>(Async.Loading)
    val users: StateFlow<Async<List<PlatformUser>>> = _users.asStateFlow()

    private val _orgs = MutableStateFlow<Async<List<PlatformOrg>>>(Async.Loading)
    val orgs: StateFlow<Async<List<PlatformOrg>>> = _orgs.asStateFlow()

    private val _subscriptions = MutableStateFlow<Async<List<PlatformSubscription>>>(Async.Loading)
    val subscriptions: StateFlow<Async<List<PlatformSubscription>>> = _subscriptions.asStateFlow()

    private val _flags = MutableStateFlow<Async<List<FeatureFlag>>>(Async.Loading)
    val flags: StateFlow<Async<List<FeatureFlag>>> = _flags.asStateFlow()

    private val _loginLogs = MutableStateFlow<Async<List<LoginLog>>>(Async.Loading)
    val loginLogs: StateFlow<Async<List<LoginLog>>> = _loginLogs.asStateFlow()

    private val _payments = MutableStateFlow<Async<List<PlatformPayment>>>(Async.Loading)
    val payments: StateFlow<Async<List<PlatformPayment>>> = _payments.asStateFlow()

    private val _audit = MutableStateFlow<Async<List<AuditEntry>>>(Async.Loading)
    val audit: StateFlow<Async<List<AuditEntry>>> = _audit.asStateFlow()

    private val _health = MutableStateFlow<Async<HealthStatus>>(Async.Loading)
    val health: StateFlow<Async<HealthStatus>> = _health.asStateFlow()

    init { refreshAll() }

    fun refreshAll() {
        load(_overview) { repo.overview() }
        load(_users) { repo.users() }
        load(_orgs) { repo.organizations() }
    }

    fun loadSubscriptions() { load(_subscriptions) { repo.subscriptions() } }
    fun loadFlags() { load(_flags) { repo.featureFlags() } }
    fun loadLoginLogs() { load(_loginLogs) { repo.loginLogs() } }
    fun loadPayments() { load(_payments) { repo.payments() } }
    fun loadAudit() { load(_audit) { repo.auditLog() } }
    fun loadHealth() { load(_health) { repo.healthStatus() } }

    fun toggleFlag(key: String, enabled: Boolean) {
        viewModelScope.launch {
            repo.toggleFlag(key, enabled)
            loadFlags()
        }
    }

    private fun <T> load(flow: MutableStateFlow<Async<T>>, call: suspend () -> ApiResult<T>) {
        flow.value = Async.Loading
        viewModelScope.launch {
            flow.value = when (val r = call()) {
                is ApiResult.Success -> Async.Success(r.data)
                is ApiResult.Failure -> Async.Failure(r.error.message)
            }
        }
    }
}
