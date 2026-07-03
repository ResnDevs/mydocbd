package health.connectedcare.nativeapp.backend

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import health.connectedcare.nativeapp.data.backend.AppNotification
import health.connectedcare.nativeapp.data.backend.BackendRepository
import health.connectedcare.nativeapp.data.backend.BroadcastBody
import health.connectedcare.nativeapp.data.backend.PlatformPatient
import health.connectedcare.nativeapp.data.backend.PlatformRx
import health.connectedcare.nativeapp.data.backend.SmsTemplate
import health.connectedcare.nativeapp.designsystem.CcCard
import health.connectedcare.nativeapp.designsystem.CcColor
import health.connectedcare.nativeapp.designsystem.CcStatusPill
import health.connectedcare.nativeapp.network.ApiResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

// ---------- shared bits ----------

@Composable
private fun AState(loading: Boolean, error: String?, empty: Boolean, emptyText: String, content: @Composable () -> Unit) {
    when {
        loading -> Box(Modifier.fillMaxSize(), Alignment.Center) { CircularProgressIndicator() }
        error != null -> Box(Modifier.fillMaxSize().padding(24.dp), Alignment.Center) { Text(error, color = CcColor.ErrorRed) }
        empty -> Box(Modifier.fillMaxSize().padding(24.dp), Alignment.Center) { Text(emptyText, color = CcColor.TextSecondary) }
        else -> content()
    }
}

@Composable
private fun Toast(msg: String?, clear: () -> Unit) {
    msg?.let {
        LaunchedEffect(it) { kotlinx.coroutines.delay(2400); clear() }
        Box(Modifier.fillMaxSize().padding(24.dp), Alignment.BottomCenter) {
            Surface(color = CcColor.Primary, shape = RoundedCornerShape(8.dp)) {
                Text(it, color = Color.White, modifier = Modifier.padding(12.dp))
            }
        }
    }
}

private val SmallBtn = PaddingValues(horizontal = 10.dp, vertical = 2.dp)

// ---------- Broadcast ----------

data class BroadcastUi(val sending: Boolean = false, val toast: String? = null)

class BackendBroadcastViewModel(private val repo: BackendRepository) : ViewModel() {
    private val _s = MutableStateFlow(BroadcastUi()); val state: StateFlow<BroadcastUi> = _s.asStateFlow()
    fun send(role: String, title: String, message: String) {
        if (title.isBlank() || message.isBlank()) { _s.value = _s.value.copy(toast = "Title and message required"); return }
        _s.value = _s.value.copy(sending = true)
        viewModelScope.launch {
            val msg = when (val r = repo.broadcast(BroadcastBody(role, title, message))) {
                is ApiResult.Success -> "Broadcast sent"
                is ApiResult.Error -> r.message
            }
            _s.value = BroadcastUi(toast = msg)
        }
    }
    fun clearToast() { _s.value = _s.value.copy(toast = null) }
}

@Composable
fun BackendBroadcastScreen(vm: BackendBroadcastViewModel) {
    val ui by vm.state.collectAsState()
    var role by remember { mutableStateOf("all") }
    var title by remember { mutableStateOf("") }
    var message by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Broadcast notification", fontWeight = FontWeight.SemiBold, fontSize = 18.sp, color = CcColor.Primary)
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) {
            listOf("all", "doctor", "patient", "assistant", "admin").forEach { r ->
                FilterChip(selected = role == r, onClick = { role = r }, label = { Text(r, fontSize = 12.sp) })
            }
        }
        OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Title") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
        OutlinedTextField(value = message, onValueChange = { message = it }, label = { Text("Message") }, modifier = Modifier.fillMaxWidth().height(120.dp))
        Button(onClick = { vm.send(role, title, message); title = ""; message = "" }, enabled = !ui.sending, modifier = Modifier.fillMaxWidth()) {
            Text(if (ui.sending) "Sending…" else "Send broadcast")
        }
    }
    Toast(ui.toast) { vm.clearToast() }
}

// ---------- SMS templates ----------

data class TemplatesUi(val loading: Boolean = false, val items: List<SmsTemplate> = emptyList(), val error: String? = null, val toast: String? = null)

class BackendTemplatesViewModel(private val repo: BackendRepository) : ViewModel() {
    private val _s = MutableStateFlow(TemplatesUi()); val state: StateFlow<TemplatesUi> = _s.asStateFlow()
    fun load() {
        _s.value = _s.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _s.value = when (val r = repo.smsTemplates()) {
                is ApiResult.Success -> _s.value.copy(loading = false, items = r.data)
                is ApiResult.Error -> _s.value.copy(loading = false, error = r.message)
            }
        }
    }
    fun save(key: String, body: String) {
        viewModelScope.launch {
            val msg = when (val r = repo.putSmsTemplate(key, body)) {
                is ApiResult.Success -> "Template saved"
                is ApiResult.Error -> r.message
            }
            _s.value = _s.value.copy(toast = msg); load()
        }
    }
    fun clearToast() { _s.value = _s.value.copy(toast = null) }
}

@Composable
fun BackendTemplatesScreen(vm: BackendTemplatesViewModel) {
    val ui by vm.state.collectAsState()
    var editing by remember { mutableStateOf<SmsTemplate?>(null) }
    var draft by remember { mutableStateOf("") }
    LaunchedEffect(Unit) { vm.load() }

    editing?.let { t ->
        AlertDialog(
            onDismissRequest = { editing = null },
            title = { Text(t.label ?: t.key) },
            text = { OutlinedTextField(value = draft, onValueChange = { draft = it }, modifier = Modifier.fillMaxWidth().height(140.dp)) },
            confirmButton = { TextButton(onClick = { vm.save(t.key, draft); editing = null }) { Text("Save") } },
            dismissButton = { TextButton(onClick = { editing = null }) { Text("Cancel") } },
        )
    }

    AState(ui.loading, ui.error, ui.items.isEmpty(), "No SMS templates.") {
        LazyColumn(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(ui.items) { t ->
                CcCard(Modifier.fillMaxWidth()) {
                    Column {
                        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                            Text(t.label ?: t.key, fontWeight = FontWeight.SemiBold)
                            OutlinedButton(onClick = { editing = t; draft = t.body }, contentPadding = SmallBtn) { Text("Edit", fontSize = 12.sp) }
                        }
                        Text(t.body, color = CcColor.TextSecondary, fontSize = 12.sp)
                    }
                }
            }
        }
    }
    Toast(ui.toast) { vm.clearToast() }
}

// ---------- Cross-org prescriptions (void / resend) ----------

data class BRxUi(val loading: Boolean = false, val items: List<PlatformRx> = emptyList(), val error: String? = null, val toast: String? = null)

class BackendRxViewModel(private val repo: BackendRepository) : ViewModel() {
    private val _s = MutableStateFlow(BRxUi()); val state: StateFlow<BRxUi> = _s.asStateFlow()
    fun load() {
        _s.value = _s.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _s.value = when (val r = repo.prescriptions()) {
                is ApiResult.Success -> _s.value.copy(loading = false, items = r.data.items)
                is ApiResult.Error -> _s.value.copy(loading = false, error = r.message)
            }
        }
    }
    fun voidRx(id: String) = act { repo.voidPrescription(id) to "Prescription voided" }
    fun resend(id: String) = act { repo.resendPrescriptionSms(id) to "SMS resent" }
    private fun act(block: suspend () -> Pair<ApiResult<Unit>, String>) {
        viewModelScope.launch {
            val (r, okMsg) = block()
            _s.value = _s.value.copy(toast = if (r is ApiResult.Success) okMsg else (r as ApiResult.Error).message)
            load()
        }
    }
    fun clearToast() { _s.value = _s.value.copy(toast = null) }
}

@Composable
fun BackendPrescriptionsScreen(vm: BackendRxViewModel) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.load() }
    AState(ui.loading, ui.error, ui.items.isEmpty(), "No prescriptions.") {
        LazyColumn(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(ui.items) { rx ->
                CcCard(Modifier.fillMaxWidth()) {
                    Column {
                        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
                            Text(rx.patientName ?: "Patient", fontWeight = FontWeight.SemiBold)
                            rx.status?.let { CcStatusPill(text = it, color = if (it == "issued") CcColor.Mint else CcColor.Orange) }
                        }
                        listOfNotNull(rx.doctorName, rx.orgName, rx.dx, rx.issuedAt).joinToString(" · ")
                            .takeIf { it.isNotBlank() }?.let { Text(it, color = CcColor.TextSecondary, fontSize = 12.sp) }
                        Row(Modifier.fillMaxWidth().padding(top = 6.dp), Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(onClick = { vm.resend(rx.id) }, contentPadding = SmallBtn) { Text("Resend SMS", fontSize = 12.sp) }
                            if (rx.status == "issued") {
                                OutlinedButton(onClick = { vm.voidRx(rx.id) }, contentPadding = SmallBtn) { Text("Void", fontSize = 12.sp, color = CcColor.ErrorRed) }
                            }
                        }
                    }
                }
            }
        }
    }
    Toast(ui.toast) { vm.clearToast() }
}

// ---------- Cross-org patients (delete / purge) ----------

data class BPatientsUi(val loading: Boolean = false, val items: List<PlatformPatient> = emptyList(), val error: String? = null, val toast: String? = null)

class BackendPatientsViewModel(private val repo: BackendRepository) : ViewModel() {
    private val _s = MutableStateFlow(BPatientsUi()); val state: StateFlow<BPatientsUi> = _s.asStateFlow()
    fun load() {
        _s.value = _s.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _s.value = when (val r = repo.patients()) {
                is ApiResult.Success -> _s.value.copy(loading = false, items = r.data.items)
                is ApiResult.Error -> _s.value.copy(loading = false, error = r.message)
            }
        }
    }
    fun delete(id: String) {
        viewModelScope.launch {
            val r = repo.deletePatient(id)
            _s.value = _s.value.copy(toast = if (r is ApiResult.Success) "Patient deleted" else (r as ApiResult.Error).message)
            load()
        }
    }
    fun purge(id: String) {
        viewModelScope.launch {
            val r = repo.purgePatient(id)
            _s.value = _s.value.copy(toast = if (r is ApiResult.Success) "Patient purged" else (r as ApiResult.Error).message)
            load()
        }
    }
    fun clearToast() { _s.value = _s.value.copy(toast = null) }
}

@Composable
fun BackendPatientsScreen(vm: BackendPatientsViewModel) {
    val ui by vm.state.collectAsState()
    var confirm by remember { mutableStateOf<Pair<PlatformPatient, Boolean>?>(null) } // (patient, purge?)
    LaunchedEffect(Unit) { vm.load() }

    confirm?.let { (p, purge) ->
        AlertDialog(
            onDismissRequest = { confirm = null },
            title = { Text(if (purge) "Purge patient?" else "Delete patient?") },
            text = { Text(if (purge) "Permanently erase ${p.name} and ALL records. Irreversible." else "Delete ${p.name}?") },
            confirmButton = {
                TextButton(onClick = { if (purge) vm.purge(p.id) else vm.delete(p.id); confirm = null }) {
                    Text(if (purge) "Purge" else "Delete", color = CcColor.ErrorRed)
                }
            },
            dismissButton = { TextButton(onClick = { confirm = null }) { Text("Cancel") } },
        )
    }

    AState(ui.loading, ui.error, ui.items.isEmpty(), "No patients.") {
        LazyColumn(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(ui.items) { p ->
                CcCard(Modifier.fillMaxWidth()) {
                    Column {
                        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
                            Text(p.name, fontWeight = FontWeight.SemiBold)
                            (p.orgName ?: p.organizationName)?.let { Text(it, color = CcColor.TextSecondary, fontSize = 12.sp) }
                        }
                        listOfNotNull(p.phone, p.age?.let { "${it}y" }).joinToString(" · ")
                            .takeIf { it.isNotBlank() }?.let { Text(it, color = CcColor.TextSecondary, fontSize = 12.sp) }
                        Row(Modifier.fillMaxWidth().padding(top = 6.dp), Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(onClick = { confirm = p to false }, contentPadding = SmallBtn) { Text("Delete", fontSize = 12.sp, color = CcColor.ErrorRed) }
                            OutlinedButton(onClick = { confirm = p to true }, contentPadding = SmallBtn) { Text("Purge", fontSize = 12.sp, color = CcColor.ErrorRed) }
                        }
                    }
                }
            }
        }
    }
    Toast(ui.toast) { vm.clearToast() }
}

// ---------- Notifications ----------

data class NotifUi(val loading: Boolean = false, val items: List<AppNotification> = emptyList(), val error: String? = null)

class BackendNotificationsViewModel(private val repo: BackendRepository) : ViewModel() {
    private val _s = MutableStateFlow(NotifUi()); val state: StateFlow<NotifUi> = _s.asStateFlow()
    fun load() {
        _s.value = _s.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _s.value = when (val r = repo.notifications()) {
                is ApiResult.Success -> NotifUi(items = r.data)
                is ApiResult.Error -> NotifUi(error = r.message)
            }
        }
    }
    fun markRead(id: String) { viewModelScope.launch { repo.markNotificationRead(id); load() } }
    fun readAll() { viewModelScope.launch { repo.readAllNotifications(); load() } }
}

@Composable
fun BackendNotificationsScreen(vm: BackendNotificationsViewModel) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.load() }
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
            Text("Notifications", fontWeight = FontWeight.SemiBold, fontSize = 18.sp, color = CcColor.Primary)
            OutlinedButton(onClick = { vm.readAll() }, contentPadding = SmallBtn) { Text("Mark all read", fontSize = 12.sp) }
        }
        AState(ui.loading, ui.error, ui.items.isEmpty(), "No notifications.") {
            LazyColumn(Modifier.fillMaxSize().padding(top = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(ui.items) { n ->
                    CcCard(Modifier.fillMaxWidth()) {
                        Column {
                            Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
                                Text(n.title ?: "Notification", fontWeight = if (n.read) FontWeight.Normal else FontWeight.SemiBold)
                                if (!n.read) OutlinedButton(onClick = { vm.markRead(n.id) }, contentPadding = SmallBtn) { Text("Read", fontSize = 11.sp) }
                            }
                            (n.message ?: n.body)?.let { Text(it, color = CcColor.TextSecondary, fontSize = 13.sp) }
                            n.createdAt?.let { Text(it, color = CcColor.TextSecondary, fontSize = 11.sp) }
                        }
                    }
                }
            }
        }
    }
}
