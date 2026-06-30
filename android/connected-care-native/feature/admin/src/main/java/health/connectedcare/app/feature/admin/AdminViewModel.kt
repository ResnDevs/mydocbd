package health.connectedcare.app.feature.admin

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import health.connectedcare.app.common.Async
import health.connectedcare.app.data.admin.AdminRepository
import health.connectedcare.app.model.AdminDashboard
import health.connectedcare.app.model.AdminDoctor
import health.connectedcare.app.model.DoctorAppointment
import health.connectedcare.app.model.PatientListItem
import health.connectedcare.app.network.ApiResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class AdminViewModel @Inject constructor(
    private val repo: AdminRepository,
) : ViewModel() {

    private val _dashboard = MutableStateFlow<Async<AdminDashboard>>(Async.Loading)
    val dashboard: StateFlow<Async<AdminDashboard>> = _dashboard.asStateFlow()

    private val _patients = MutableStateFlow<Async<List<PatientListItem>>>(Async.Loading)
    val patients: StateFlow<Async<List<PatientListItem>>> = _patients.asStateFlow()

    private val _doctors = MutableStateFlow<Async<List<AdminDoctor>>>(Async.Loading)
    val doctors: StateFlow<Async<List<AdminDoctor>>> = _doctors.asStateFlow()

    private val _appointments = MutableStateFlow<Async<List<DoctorAppointment>>>(Async.Loading)
    val appointments: StateFlow<Async<List<DoctorAppointment>>> = _appointments.asStateFlow()

    init { refreshAll() }

    fun refreshAll() {
        load(_dashboard) { repo.dashboard() }
        load(_patients) { repo.patients() }
        load(_doctors) { repo.doctors() }
        load(_appointments) { repo.appointments() }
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
