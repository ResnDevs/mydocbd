package health.connectedcare.app.feature.backend

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import health.connectedcare.app.common.Async
import health.connectedcare.app.data.backend.BackendRepository
import health.connectedcare.app.model.PlatformOrg
import health.connectedcare.app.model.PlatformOverview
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

    init { refreshAll() }

    fun refreshAll() {
        load(_overview) { repo.overview() }
        load(_users) { repo.users() }
        load(_orgs) { repo.organizations() }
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
