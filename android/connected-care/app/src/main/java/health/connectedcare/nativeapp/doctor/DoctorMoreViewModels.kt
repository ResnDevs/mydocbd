package health.connectedcare.nativeapp.doctor

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import health.connectedcare.nativeapp.data.doctor.AiChatTurn
import health.connectedcare.nativeapp.data.doctor.AssistantLink
import health.connectedcare.nativeapp.data.doctor.BillingPlan
import health.connectedcare.nativeapp.data.doctor.Chamber
import health.connectedcare.nativeapp.data.doctor.ChatMessage
import health.connectedcare.nativeapp.data.doctor.CreateChamberBody
import health.connectedcare.nativeapp.data.doctor.DoctorAnalytics
import health.connectedcare.nativeapp.data.doctor.DoctorProfile
import health.connectedcare.nativeapp.data.doctor.DoctorRepository
import health.connectedcare.nativeapp.data.doctor.Drug
import health.connectedcare.nativeapp.data.doctor.FollowUp
import health.connectedcare.nativeapp.data.doctor.InboxThread
import health.connectedcare.nativeapp.data.doctor.Subscription
import health.connectedcare.nativeapp.network.ApiResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

// ---------- Drug search ----------
data class DrugSearchUiState(
    val query: String = "",
    val loading: Boolean = false,
    val drugs: List<Drug> = emptyList(),
    val error: String? = null,
)

class DrugSearchViewModel(private val repo: DoctorRepository) : ViewModel() {
    private val _state = MutableStateFlow(DrugSearchUiState())
    val state: StateFlow<DrugSearchUiState> = _state.asStateFlow()

    fun onQuery(q: String) {
        _state.value = _state.value.copy(query = q)
        if (q.length < 2) {
            _state.value = _state.value.copy(drugs = emptyList())
            return
        }
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.drugs(q, 30)) {
                is ApiResult.Success -> _state.value.copy(loading = false, drugs = r.data)
                is ApiResult.Error -> _state.value.copy(loading = false, error = r.message)
            }
        }
    }
}

// ---------- Follow-ups ----------
data class FollowUpsUiState(
    val loading: Boolean = false,
    val items: List<FollowUp> = emptyList(),
    val error: String? = null,
    val toast: String? = null,
)

class FollowUpsViewModel(private val repo: DoctorRepository) : ViewModel() {
    private val _state = MutableStateFlow(FollowUpsUiState())
    val state: StateFlow<FollowUpsUiState> = _state.asStateFlow()

    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.followUps()) {
                is ApiResult.Success -> FollowUpsUiState(items = r.data)
                is ApiResult.Error -> FollowUpsUiState(error = r.message)
            }
        }
    }

    fun remind(id: String) {
        viewModelScope.launch {
            val msg = when (val r = repo.remindFollowUp(id)) {
                is ApiResult.Success -> "Reminder sent"
                is ApiResult.Error -> r.message
            }
            _state.value = _state.value.copy(toast = msg)
        }
    }

    fun clearToast() { _state.value = _state.value.copy(toast = null) }
}

// ---------- Analytics ----------
data class AnalyticsUiState(
    val loading: Boolean = false,
    val data: DoctorAnalytics? = null,
    val error: String? = null,
)

class DoctorAnalyticsViewModel(private val repo: DoctorRepository) : ViewModel() {
    private val _state = MutableStateFlow(AnalyticsUiState())
    val state: StateFlow<AnalyticsUiState> = _state.asStateFlow()

    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.analytics()) {
                is ApiResult.Success -> AnalyticsUiState(data = r.data)
                is ApiResult.Error -> AnalyticsUiState(error = r.message)
            }
        }
    }
}

// ---------- Assistants ----------
data class AssistantsUiState(
    val loading: Boolean = false,
    val items: List<AssistantLink> = emptyList(),
    val error: String? = null,
    val toast: String? = null,
)

class DoctorAssistantsViewModel(private val repo: DoctorRepository) : ViewModel() {
    private val _state = MutableStateFlow(AssistantsUiState())
    val state: StateFlow<AssistantsUiState> = _state.asStateFlow()

    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.assistants()) {
                is ApiResult.Success -> AssistantsUiState(items = r.data)
                is ApiResult.Error -> AssistantsUiState(error = r.message)
            }
        }
    }

    fun invite(name: String, phone: String, email: String) {
        if (name.isBlank() || (phone.isBlank() && email.isBlank())) {
            _state.value = _state.value.copy(toast = "Name + phone or email required"); return
        }
        viewModelScope.launch {
            val msg = when (val r = repo.inviteAssistant(name.trim(), phone.ifBlank { null }, email.ifBlank { null })) {
                is ApiResult.Success -> "Invite sent"
                is ApiResult.Error -> r.message
            }
            _state.value = _state.value.copy(toast = msg)
            load()
        }
    }

    fun clearToast() { _state.value = _state.value.copy(toast = null) }
}

// ---------- Profile ----------
data class DoctorProfileUiState(
    val loading: Boolean = false,
    val data: DoctorProfile? = null,
    val error: String? = null,
)

class DoctorProfileViewModel(private val repo: DoctorRepository) : ViewModel() {
    private val _state = MutableStateFlow(DoctorProfileUiState())
    val state: StateFlow<DoctorProfileUiState> = _state.asStateFlow()

    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.profile()) {
                is ApiResult.Success -> DoctorProfileUiState(data = r.data)
                is ApiResult.Error -> DoctorProfileUiState(error = r.message)
            }
        }
    }
}

// ---------- Subscription ----------
data class SubscriptionUiState(
    val loading: Boolean = false,
    val subscription: Subscription? = null,
    val plans: List<BillingPlan> = emptyList(),
    val error: String? = null,
    val checkoutUrl: String? = null,
    val toast: String? = null,
)

class DoctorSubscriptionViewModel(private val repo: DoctorRepository) : ViewModel() {
    private val _state = MutableStateFlow(SubscriptionUiState())
    val state: StateFlow<SubscriptionUiState> = _state.asStateFlow()

    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            val sub = repo.subscription()
            val plans = repo.plans()
            _state.value = _state.value.copy(
                loading = false,
                subscription = (sub as? ApiResult.Success)?.data,
                plans = (plans as? ApiResult.Success)?.data ?: emptyList(),
                error = (sub as? ApiResult.Error)?.message,
            )
        }
    }

    /** Starts checkout; emits [checkoutUrl] for the screen to open in a browser tab. */
    fun pay(planId: String) {
        viewModelScope.launch {
            when (val r = repo.pay(planId, "bkash")) {
                is ApiResult.Success -> {
                    val url = r.data.gatewayUrl
                    _state.value = _state.value.copy(
                        checkoutUrl = url,
                        toast = if (url == null) (if (r.data.demoMode) "Demo payment started" else "No checkout URL") else null,
                    )
                }
                is ApiResult.Error -> _state.value = _state.value.copy(toast = r.message)
            }
        }
    }

    fun consumeCheckout() { _state.value = _state.value.copy(checkoutUrl = null) }
    fun clearToast() { _state.value = _state.value.copy(toast = null) }
}

// ---------- AI chat ----------
data class AiChatUiState(
    val messages: List<AiChatTurn> = emptyList(),
    val sending: Boolean = false,
    val error: String? = null,
)

class AiChatViewModel(private val repo: DoctorRepository) : ViewModel() {
    private val _state = MutableStateFlow(AiChatUiState())
    val state: StateFlow<AiChatUiState> = _state.asStateFlow()

    fun send(text: String) {
        if (text.isBlank() || _state.value.sending) return
        val history = _state.value.messages
        val withUser = history + AiChatTurn("user", text)
        _state.value = _state.value.copy(messages = withUser, sending = true, error = null)
        viewModelScope.launch {
            when (val r = repo.aiChat(text, history)) {
                is ApiResult.Success ->
                    _state.value = _state.value.copy(
                        messages = withUser + AiChatTurn("assistant", r.data.reply),
                        sending = false,
                    )
                is ApiResult.Error ->
                    _state.value = _state.value.copy(sending = false, error = r.message)
            }
        }
    }
}

// ---------- Messages ----------
data class MessagesUiState(
    val loading: Boolean = false,
    val inbox: List<InboxThread> = emptyList(),
    val openPatientId: String? = null,
    val openPatientName: String? = null,
    val thread: List<ChatMessage> = emptyList(),
    val error: String? = null,
)

class DoctorMessagesViewModel(private val repo: DoctorRepository) : ViewModel() {
    private val _state = MutableStateFlow(MessagesUiState())
    val state: StateFlow<MessagesUiState> = _state.asStateFlow()

    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.inbox()) {
                is ApiResult.Success -> _state.value.copy(loading = false, inbox = r.data)
                is ApiResult.Error -> _state.value.copy(loading = false, error = r.message)
            }
        }
    }

    fun open(id: String, name: String) {
        _state.value = _state.value.copy(openPatientId = id, openPatientName = name, thread = emptyList())
        viewModelScope.launch {
            when (val r = repo.patientMessages(id)) {
                is ApiResult.Success -> _state.value = _state.value.copy(thread = r.data)
                is ApiResult.Error -> _state.value = _state.value.copy(error = r.message)
            }
        }
    }

    fun back() { _state.value = _state.value.copy(openPatientId = null, openPatientName = null, thread = emptyList()) }

    fun send(text: String) {
        val id = _state.value.openPatientId ?: return
        if (text.isBlank()) return
        viewModelScope.launch {
            when (repo.sendMessage(id, text)) {
                is ApiResult.Success -> open(id, _state.value.openPatientName ?: "")
                is ApiResult.Error -> {}
            }
        }
    }
}

// ---------- My chambers ----------
data class ChambersUiState(
    val loading: Boolean = false,
    val items: List<Chamber> = emptyList(),
    val error: String? = null,
    val toast: String? = null,
)

class DoctorChambersViewModel(private val repo: DoctorRepository) : ViewModel() {
    private val _state = MutableStateFlow(ChambersUiState())
    val state: StateFlow<ChambersUiState> = _state.asStateFlow()

    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.chambers()) {
                is ApiResult.Success -> ChambersUiState(items = r.data)
                is ApiResult.Error -> ChambersUiState(error = r.message)
            }
        }
    }

    fun add(name: String, city: String, address: String, schedule: String) {
        if (name.length < 2 || city.isBlank() || address.isBlank()) {
            _state.value = _state.value.copy(error = "Name, city and address are required"); return
        }
        viewModelScope.launch {
            when (val r = repo.createChamber(CreateChamberBody(name.trim(), city.trim(), address.trim(), schedule.trim()))) {
                is ApiResult.Success -> _state.value = _state.value.copy(toast = "Chamber added").also { load() }
                is ApiResult.Error -> _state.value = _state.value.copy(error = r.message)
            }
        }
    }

    fun clearToast() { _state.value = _state.value.copy(toast = null) }
}
