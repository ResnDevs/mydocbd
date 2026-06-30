package health.connectedcare.app.feature.blood

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import health.connectedcare.app.common.Async
import health.connectedcare.app.data.blood.BloodRepository
import health.connectedcare.app.model.BloodContactRequest
import health.connectedcare.app.model.BloodDonor
import health.connectedcare.app.model.BloodDonorRegisterRequest
import health.connectedcare.app.model.BloodRequestRequest
import health.connectedcare.app.model.BloodStats
import health.connectedcare.app.network.ApiResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class BloodViewModel @Inject constructor(
    private val repo: BloodRepository,
) : ViewModel() {

    private val _stats = MutableStateFlow<Async<BloodStats>>(Async.Loading)
    val stats: StateFlow<Async<BloodStats>> = _stats.asStateFlow()

    private val _search = MutableStateFlow<Async<List<BloodDonor>>?>(null)
    val search: StateFlow<Async<List<BloodDonor>>?> = _search.asStateFlow()

    init { loadStats() }

    fun loadStats() {
        _stats.value = Async.Loading
        viewModelScope.launch {
            _stats.value = when (val r = repo.stats()) {
                is ApiResult.Success -> Async.Success(r.data)
                is ApiResult.Failure -> Async.Failure(r.error.message)
            }
        }
    }

    fun doSearch(bloodGroup: String?, district: String?) {
        _search.value = Async.Loading
        viewModelScope.launch {
            _search.value = when (val r = repo.search(bloodGroup, district)) {
                is ApiResult.Success -> Async.Success(r.data.items)
                is ApiResult.Failure -> Async.Failure(r.error.message)
            }
        }
    }

    /** Fires the call and reports null on success or an error message. */
    fun registerDonor(req: BloodDonorRegisterRequest, onDone: (String?) -> Unit) {
        viewModelScope.launch {
            onDone(
                when (val r = repo.register(req)) {
                    is ApiResult.Success -> { loadStats(); null }
                    is ApiResult.Failure -> r.error.message
                },
            )
        }
    }

    fun submitRequest(req: BloodRequestRequest, onDone: (String?) -> Unit) {
        viewModelScope.launch {
            onDone(
                when (val r = repo.request(req)) {
                    is ApiResult.Success -> null
                    is ApiResult.Failure -> r.error.message
                },
            )
        }
    }

    fun submitContact(req: BloodContactRequest, onDone: (String?) -> Unit) {
        viewModelScope.launch {
            onDone(
                when (val r = repo.contact(req)) {
                    is ApiResult.Success -> null
                    is ApiResult.Failure -> r.error.message
                },
            )
        }
    }
}
