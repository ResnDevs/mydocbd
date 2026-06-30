package health.connectedcare.app.feature.org

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import health.connectedcare.app.common.Async
import health.connectedcare.app.data.org.OrgRepository
import health.connectedcare.app.model.CreateOrgDoctorRequest
import health.connectedcare.app.model.OrgDoctor
import health.connectedcare.app.model.OrgInfo
import health.connectedcare.app.network.ApiResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class OrgViewModel @Inject constructor(
    private val repo: OrgRepository,
) : ViewModel() {

    private val _overview = MutableStateFlow<Async<OrgInfo>>(Async.Loading)
    val overview: StateFlow<Async<OrgInfo>> = _overview.asStateFlow()

    private val _billing = MutableStateFlow<Async<OrgInfo>>(Async.Loading)
    val billing: StateFlow<Async<OrgInfo>> = _billing.asStateFlow()

    private val _doctors = MutableStateFlow<Async<List<OrgDoctor>>>(Async.Loading)
    val doctors: StateFlow<Async<List<OrgDoctor>>> = _doctors.asStateFlow()

    init { refreshAll() }

    fun refreshAll() {
        load(_overview) { repo.overview() }
        load(_billing) { repo.billing() }
        load(_doctors) { repo.doctors() }
    }

    fun addDoctor(body: CreateOrgDoctorRequest, onDone: (String?) -> Unit) {
        viewModelScope.launch {
            when (val r = repo.addDoctor(body)) {
                is ApiResult.Success -> { onDone(null); load(_doctors) { repo.doctors() } }
                is ApiResult.Failure -> onDone(r.error.message)
            }
        }
    }

    fun setDoctorActive(id: String, active: Boolean, onDone: (String?) -> Unit) {
        viewModelScope.launch {
            when (val r = repo.setDoctorActive(id, active)) {
                is ApiResult.Success -> { onDone(null); load(_doctors) { repo.doctors() } }
                is ApiResult.Failure -> onDone(r.error.message)
            }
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
