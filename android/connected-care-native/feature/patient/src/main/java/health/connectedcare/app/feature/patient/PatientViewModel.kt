package health.connectedcare.app.feature.patient

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import health.connectedcare.app.common.Async
import health.connectedcare.app.data.patient.PatientRepository
import health.connectedcare.app.model.Appointment
import health.connectedcare.app.model.HistoryEvent
import health.connectedcare.app.model.Medicine
import health.connectedcare.app.model.PatientProfile
import health.connectedcare.app.network.ApiResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class PatientViewModel @Inject constructor(
    private val repo: PatientRepository,
) : ViewModel() {

    private val _profile = MutableStateFlow<Async<PatientProfile>>(Async.Loading)
    val profile: StateFlow<Async<PatientProfile>> = _profile.asStateFlow()

    private val _appointments = MutableStateFlow<Async<List<Appointment>>>(Async.Loading)
    val appointments: StateFlow<Async<List<Appointment>>> = _appointments.asStateFlow()

    private val _medicines = MutableStateFlow<Async<List<Medicine>>>(Async.Loading)
    val medicines: StateFlow<Async<List<Medicine>>> = _medicines.asStateFlow()

    private val _history = MutableStateFlow<Async<List<HistoryEvent>>>(Async.Loading)
    val history: StateFlow<Async<List<HistoryEvent>>> = _history.asStateFlow()

    init { refreshAll() }

    fun refreshAll() {
        load(_profile) { repo.profile() }
        load(_appointments) { repo.appointments() }
        load(_medicines) { repo.medicines() }
        load(_history) { repo.history() }
    }

    fun markTaken(doseId: String) {
        viewModelScope.launch {
            repo.markMedicineTaken(doseId)
            load(_medicines) { repo.medicines() }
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
