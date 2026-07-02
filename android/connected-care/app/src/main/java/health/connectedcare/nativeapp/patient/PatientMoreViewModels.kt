package health.connectedcare.nativeapp.patient

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import health.connectedcare.nativeapp.data.patient.AddFamilyBody
import health.connectedcare.nativeapp.data.patient.BloodDonor
import health.connectedcare.nativeapp.data.patient.FamilyMember
import health.connectedcare.nativeapp.data.patient.PatientAiTurn
import health.connectedcare.nativeapp.data.patient.PatientHistoryEvent
import health.connectedcare.nativeapp.data.patient.PatientRepository
import health.connectedcare.nativeapp.data.patient.Refill
import health.connectedcare.nativeapp.data.patient.Reminder
import health.connectedcare.nativeapp.data.patient.Vital
import health.connectedcare.nativeapp.network.ApiResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

// ---------- History ----------
data class HistoryUiState(val loading: Boolean = false, val items: List<PatientHistoryEvent> = emptyList(), val error: String? = null)

class PatientHistoryViewModel(private val repo: PatientRepository) : ViewModel() {
    private val _state = MutableStateFlow(HistoryUiState())
    val state: StateFlow<HistoryUiState> = _state.asStateFlow()
    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.history()) {
                is ApiResult.Success -> HistoryUiState(items = r.data)
                is ApiResult.Error -> HistoryUiState(error = r.message)
            }
        }
    }
}

// ---------- Health tools (vitals + reminders + refills) ----------
data class HealthUiState(
    val loading: Boolean = false,
    val vitals: List<Vital> = emptyList(),
    val reminders: List<Reminder> = emptyList(),
    val refills: List<Refill> = emptyList(),
    val error: String? = null,
)

class PatientHealthViewModel(private val repo: PatientRepository) : ViewModel() {
    private val _state = MutableStateFlow(HealthUiState())
    val state: StateFlow<HealthUiState> = _state.asStateFlow()
    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            val v = repo.vitals()
            val rem = repo.reminders()
            val ref = repo.refills()
            _state.value = HealthUiState(
                vitals = (v as? ApiResult.Success)?.data ?: emptyList(),
                reminders = (rem as? ApiResult.Success)?.data ?: emptyList(),
                refills = (ref as? ApiResult.Success)?.data ?: emptyList(),
                error = (v as? ApiResult.Error)?.message,
            )
        }
    }

    fun markReminderTaken(id: String) {
        viewModelScope.launch {
            repo.reminderTaken(id)
            load()
        }
    }
}

// ---------- Family ----------
data class FamilyUiState(val loading: Boolean = false, val items: List<FamilyMember> = emptyList(), val error: String? = null)

class PatientFamilyViewModel(private val repo: PatientRepository) : ViewModel() {
    private val _state = MutableStateFlow(FamilyUiState())
    val state: StateFlow<FamilyUiState> = _state.asStateFlow()
    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.family()) {
                is ApiResult.Success -> FamilyUiState(items = r.data)
                is ApiResult.Error -> FamilyUiState(error = r.message)
            }
        }
    }

    fun add(name: String, relation: String, phone: String) {
        if (name.isBlank()) return
        viewModelScope.launch {
            repo.addFamily(AddFamilyBody(name, relation.ifBlank { null }, phone.ifBlank { null }))
            load()
        }
    }
}

// ---------- Need blood ----------
data class NeedBloodUiState(
    val loading: Boolean = false,
    val donors: List<BloodDonor> = emptyList(),
    val hotline: String? = null,
    val total: Int = 0,
    val available: Int = 0,
    val error: String? = null,
)

class NeedBloodViewModel(private val repo: PatientRepository) : ViewModel() {
    private val _state = MutableStateFlow(NeedBloodUiState())
    val state: StateFlow<NeedBloodUiState> = _state.asStateFlow()

    fun loadStats() {
        viewModelScope.launch {
            when (val r = repo.bloodStats()) {
                is ApiResult.Success -> _state.value = _state.value.copy(hotline = r.data.emergencyHotline, total = r.data.totalDonors, available = r.data.availableDonors)
                is ApiResult.Error -> {}
            }
        }
    }

    fun search(bloodGroup: String, district: String) {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.searchDonors(bloodGroup, district)) {
                is ApiResult.Success -> _state.value.copy(loading = false, donors = r.data.items)
                is ApiResult.Error -> _state.value.copy(loading = false, error = r.message)
            }
        }
    }
}

// ---------- Patient AI ----------
data class PatientAiUiState(val messages: List<PatientAiTurn> = emptyList(), val sending: Boolean = false, val error: String? = null)

class PatientAiViewModel(private val repo: PatientRepository) : ViewModel() {
    private val _state = MutableStateFlow(PatientAiUiState())
    val state: StateFlow<PatientAiUiState> = _state.asStateFlow()
    fun send(text: String) {
        if (text.isBlank() || _state.value.sending) return
        val history = _state.value.messages
        val withUser = history + PatientAiTurn("user", text)
        _state.value = _state.value.copy(messages = withUser, sending = true, error = null)
        viewModelScope.launch {
            when (val r = repo.aiChat(text, history)) {
                is ApiResult.Success -> _state.value = _state.value.copy(messages = withUser + PatientAiTurn("assistant", r.data.reply), sending = false)
                is ApiResult.Error -> _state.value = _state.value.copy(sending = false, error = r.message)
            }
        }
    }
}
