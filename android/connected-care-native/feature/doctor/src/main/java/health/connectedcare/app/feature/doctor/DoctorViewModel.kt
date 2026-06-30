package health.connectedcare.app.feature.doctor

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import health.connectedcare.app.common.Async
import health.connectedcare.app.data.doctor.DoctorRepository
import health.connectedcare.app.model.DoctorAppointment
import health.connectedcare.app.model.DoctorDashboard
import health.connectedcare.app.model.Drug
import health.connectedcare.app.model.PatientListItem
import health.connectedcare.app.network.ApiResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class DoctorViewModel @Inject constructor(
    private val repo: DoctorRepository,
) : ViewModel() {

    private val _dashboard = MutableStateFlow<Async<DoctorDashboard>>(Async.Loading)
    val dashboard: StateFlow<Async<DoctorDashboard>> = _dashboard.asStateFlow()

    private val _patients = MutableStateFlow<Async<List<PatientListItem>>>(Async.Loading)
    val patients: StateFlow<Async<List<PatientListItem>>> = _patients.asStateFlow()

    private val _appointments = MutableStateFlow<Async<List<DoctorAppointment>>>(Async.Loading)
    val appointments: StateFlow<Async<List<DoctorAppointment>>> = _appointments.asStateFlow()

    private val _drugs = MutableStateFlow<Async<List<Drug>>?>(null)
    val drugs: StateFlow<Async<List<Drug>>?> = _drugs.asStateFlow()

    init { refreshAll() }

    fun refreshAll() {
        load(_dashboard) { repo.dashboard() }
        load(_patients) { repo.patients() }
        load(_appointments) { repo.appointments() }
    }

    fun searchDrugs(query: String) {
        if (query.trim().length < 2) {
            _drugs.value = Async.Success(emptyList())
            return
        }
        _drugs.value = Async.Loading
        viewModelScope.launch {
            _drugs.value = when (val r = repo.searchDrugs(query.trim())) {
                is ApiResult.Success -> Async.Success(r.data)
                is ApiResult.Failure -> Async.Failure(r.error.message)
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
