package health.connectedcare.nativeapp.patient

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import health.connectedcare.nativeapp.data.patient.Medicine
import health.connectedcare.nativeapp.data.patient.PatientAppointment
import health.connectedcare.nativeapp.data.patient.PatientPrescription
import health.connectedcare.nativeapp.data.patient.PatientProfile
import health.connectedcare.nativeapp.data.patient.PatientRepository
import health.connectedcare.nativeapp.data.patient.QueueStatus
import health.connectedcare.nativeapp.network.ApiResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

// ---------- Home ----------

data class HomeUiState(
    val loading: Boolean = false,
    val profile: PatientProfile? = null,
    val queue: QueueStatus? = null,
    val nextAppointment: PatientAppointment? = null,
    val medicines: List<Medicine> = emptyList(),
    val error: String? = null,
)

class HomeViewModel(private val repo: PatientRepository) : ViewModel() {
    private val _state = MutableStateFlow(HomeUiState())
    val state: StateFlow<HomeUiState> = _state.asStateFlow()

    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            // Each section loads independently — a failure in one (e.g. profile
            // 404 for an incompletely-seeded account) must not blank the whole
            // Home screen. Only surface an error if EVERYTHING failed.
            val profile = (repo.profile() as? ApiResult.Success)?.data
            val queue = (repo.queue() as? ApiResult.Success)?.data
            val appts = (repo.appointments() as? ApiResult.Success)?.data
            val meds = (repo.medicines() as? ApiResult.Success)?.data
            val allFailed = profile == null && queue == null && appts == null && meds == null
            _state.value = HomeUiState(
                loading = false,
                profile = profile,
                queue = queue,
                nextAppointment = appts?.firstOrNull { it.status?.lowercase() != "cancelled" },
                medicines = meds ?: emptyList(),
                error = if (allFailed) "Couldn't load your data. Check your connection." else null,
            )
        }
    }
}

// ---------- Medicines ----------

data class MedicinesUiState(
    val loading: Boolean = false,
    val medicines: List<Medicine> = emptyList(),
    val error: String? = null,
)

class MedicinesViewModel(private val repo: PatientRepository) : ViewModel() {
    private val _state = MutableStateFlow(MedicinesUiState())
    val state: StateFlow<MedicinesUiState> = _state.asStateFlow()

    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.medicines()) {
                is ApiResult.Success -> MedicinesUiState(medicines = r.data)
                is ApiResult.Error -> MedicinesUiState(error = r.message)
            }
        }
    }

    fun markTaken(doseId: String) {
        viewModelScope.launch {
            when (repo.markTaken(doseId)) {
                is ApiResult.Success -> load()
                is ApiResult.Error -> {}
            }
        }
    }
}

// ---------- Prescriptions ----------

data class PrescriptionsUiState(
    val loading: Boolean = false,
    val prescriptions: List<PatientPrescription> = emptyList(),
    val error: String? = null,
)

class PatientPrescriptionsViewModel(private val repo: PatientRepository) : ViewModel() {
    private val _state = MutableStateFlow(PrescriptionsUiState())
    val state: StateFlow<PrescriptionsUiState> = _state.asStateFlow()

    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.prescriptions()) {
                is ApiResult.Success -> PrescriptionsUiState(prescriptions = r.data)
                is ApiResult.Error -> PrescriptionsUiState(error = r.message)
            }
        }
    }
}

// ---------- Appointments ----------

data class PatientAppointmentsUiState(
    val loading: Boolean = false,
    val appointments: List<PatientAppointment> = emptyList(),
    val error: String? = null,
)

class PatientAppointmentsViewModel(private val repo: PatientRepository) : ViewModel() {
    private val _state = MutableStateFlow(PatientAppointmentsUiState())
    val state: StateFlow<PatientAppointmentsUiState> = _state.asStateFlow()

    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.appointments()) {
                is ApiResult.Success -> PatientAppointmentsUiState(appointments = r.data)
                is ApiResult.Error -> PatientAppointmentsUiState(error = r.message)
            }
        }
    }

    fun cancel(id: String) {
        viewModelScope.launch {
            when (repo.cancelAppointment(id)) {
                is ApiResult.Success -> load()
                is ApiResult.Error -> {}
            }
        }
    }
}

// ---------- Profile ----------

data class PatientProfileUiState(
    val loading: Boolean = false,
    val profile: PatientProfile? = null,
    val error: String? = null,
)

class PatientProfileViewModel(private val repo: PatientRepository) : ViewModel() {
    private val _state = MutableStateFlow(PatientProfileUiState())
    val state: StateFlow<PatientProfileUiState> = _state.asStateFlow()

    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.profile()) {
                is ApiResult.Success -> PatientProfileUiState(profile = r.data)
                is ApiResult.Error -> PatientProfileUiState(error = r.message)
            }
        }
    }
}
