package health.connectedcare.app.feature.doctor

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import health.connectedcare.app.designsystem.component.CcBarChart
import health.connectedcare.app.designsystem.component.CcButton
import health.connectedcare.app.designsystem.component.CcButtonSize
import health.connectedcare.app.designsystem.component.CcButtonVariant
import health.connectedcare.app.designsystem.component.CcCard
import health.connectedcare.app.designsystem.component.CcTextField
import health.connectedcare.app.designsystem.theme.CcSpacing
import health.connectedcare.app.designsystem.theme.LocalCcColors
import health.connectedcare.app.model.AiChatMessage
import health.connectedcare.app.model.AssistantListItem
import health.connectedcare.app.model.Chamber
import health.connectedcare.app.model.DoctorAnalytics
import health.connectedcare.app.model.DoctorProfile
import health.connectedcare.app.model.FollowUpEntry
import health.connectedcare.app.model.MessageThread
import health.connectedcare.app.ui.AsyncContent

// --- Chambers ---

@Composable
fun DoctorChambersScreen(vm: DoctorViewModel, modifier: Modifier = Modifier) {
    val chambers by vm.chambers.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    LaunchedEffect(Unit) { /* chambers loaded in refreshAll */ }
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Chambers", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(chambers, onRetry = { /* no reload here */ }) { list ->
            if (list.isEmpty()) {
                Text("No chambers configured.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            } else {
                LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                    items(list, key = { it.id }) { ChamberCard(it) }
                }
            }
        }
    }
}

@Composable
private fun ChamberCard(c: Chamber) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(c.name, style = MaterialTheme.typography.titleMedium, color = cc.heading, fontWeight = FontWeight.SemiBold)
                listOfNotNull(c.city, c.address).joinToString(", ").takeIf { it.isNotBlank() }
                    ?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.muted) }
                c.phone?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.muted) }
            }
            if (c.active) {
                Text("Active", style = MaterialTheme.typography.bodySmall, color = cc.success)
            }
        }
    }
}

// --- Follow-ups ---

@Composable
fun DoctorFollowUpsScreen(vm: DoctorViewModel, modifier: Modifier = Modifier) {
    val followUps by vm.followUps.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    LaunchedEffect(Unit) { vm.loadFollowUps() }
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Follow-ups", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        Text("Patients due for a follow-up visit", style = MaterialTheme.typography.bodySmall, color = cc.muted)
        AsyncContent(followUps, onRetry = vm::loadFollowUps) { list ->
            if (list.isEmpty()) {
                Text("No follow-ups pending.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            } else {
                LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                    items(list, key = { it.patientId }) { FollowUpCard(it) }
                }
            }
        }
    }
}

@Composable
private fun FollowUpCard(f: FollowUpEntry) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Text(f.name, style = MaterialTheme.typography.titleMedium, color = cc.heading, fontWeight = FontWeight.SemiBold)
        val sub = buildString {
            if (f.daysOverdue > 0) append("${f.daysOverdue}d overdue")
            f.lastVisit?.let { append(" · Last: $it") }
            f.diagnosis?.let { append(" · $it") }
            f.blood?.let { append(" · $it") }
        }
        if (sub.isNotBlank()) Text(sub, style = MaterialTheme.typography.bodySmall, color = cc.muted)
    }
}

// --- Analytics ---

@Composable
fun DoctorAnalyticsScreen(vm: DoctorViewModel, modifier: Modifier = Modifier) {
    val analytics by vm.analytics.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    LaunchedEffect(Unit) { vm.loadAnalytics() }
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.md)) {
        Text("Analytics", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(analytics, onRetry = vm::loadAnalytics) { data ->
            Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                StatTile("Patients", data.totalPatients.toString(), Modifier.weight(1f))
                StatTile("Prescriptions", data.totalPrescriptions.toString(), Modifier.weight(1f))
                StatTile("Revenue (৳)", data.totalRevenueBdt.toLong().toString(), Modifier.weight(1f))
            }
            if (data.weeklyVolume.isNotEmpty()) {
                Text("Patients per week", style = MaterialTheme.typography.titleMedium, color = cc.heading)
                CcCard(Modifier.fillMaxWidth()) {
                    CcBarChart(data.weeklyVolume.map { it.label to it.patients }, barColor = cc.primary)
                }
                Text("Prescriptions per week", style = MaterialTheme.typography.titleMedium, color = cc.heading)
                CcCard(Modifier.fillMaxWidth()) {
                    CcBarChart(data.weeklyVolume.map { it.label to it.prescriptions }, barColor = cc.success)
                }
            }
        }
    }
}

@Composable
private fun StatTile(label: String, value: String, modifier: Modifier = Modifier) {
    val cc = LocalCcColors.current
    CcCard(modifier) {
        Text(value, style = MaterialTheme.typography.headlineMedium, color = cc.primary, fontWeight = FontWeight.Bold)
        Text(label, style = MaterialTheme.typography.bodySmall, color = cc.muted)
    }
}

// --- Assistants ---

@Composable
fun DoctorAssistantsScreen(vm: DoctorViewModel, modifier: Modifier = Modifier) {
    val assistants by vm.assistants.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    LaunchedEffect(Unit) { vm.loadAssistants() }
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Assistants", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(assistants, onRetry = vm::loadAssistants) { list ->
            if (list.isEmpty()) {
                Text("No assistants. Invite one from the web portal.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            } else {
                LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                    items(list, key = { it.id }) { AssistantCard(it) }
                }
            }
        }
    }
}

@Composable
private fun AssistantCard(a: AssistantListItem) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Column(Modifier.weight(1f)) {
                Text(a.name ?: "Assistant", style = MaterialTheme.typography.titleMedium, color = cc.heading)
                listOfNotNull(a.phone, a.email).joinToString(" · ").takeIf { it.isNotBlank() }
                    ?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.muted) }
            }
            Text(if (a.active) "Active" else "Inactive",
                style = MaterialTheme.typography.bodySmall,
                color = if (a.active) cc.success else cc.muted)
        }
    }
}

// --- Messages ---

@Composable
fun DoctorMessagesScreen(vm: DoctorViewModel, modifier: Modifier = Modifier) {
    val messages by vm.messages.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    LaunchedEffect(Unit) { vm.loadMessages() }
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Messages", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(messages, onRetry = vm::loadMessages) { list ->
            if (list.isEmpty()) {
                Text("No messages.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            } else {
                LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                    items(list, key = { it.id }) { MessageRow(it) }
                }
            }
        }
    }
}

@Composable
private fun MessageRow(m: MessageThread) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.Top) {
            Column(Modifier.weight(1f)) {
                Text(m.from ?: "Unknown", style = MaterialTheme.typography.titleSmall,
                    color = if (m.unread) cc.heading else cc.muted, fontWeight = if (m.unread) FontWeight.Bold else FontWeight.Normal)
                m.subject?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = cc.heading) }
                m.preview?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.muted, maxLines = 2) }
            }
            if (m.unread) {
                Text("●", color = cc.primary, style = MaterialTheme.typography.bodySmall)
            }
        }
    }
}

// --- Profile ---

@Composable
fun DoctorProfileScreen(vm: DoctorViewModel, modifier: Modifier = Modifier) {
    val profile by vm.profile.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    val context = LocalContext.current
    var avatarStatus by remember { mutableStateOf<String?>(null) }
    var avatarBusy by remember { mutableStateOf(false) }
    var signatureStatus by remember { mutableStateOf<String?>(null) }
    var signatureBusy by remember { mutableStateOf(false) }

    fun readBytes(uri: android.net.Uri): ByteArray? =
        runCatching { context.contentResolver.openInputStream(uri)?.use { it.readBytes() } }.getOrNull()

    val avatarPicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        val bytes = readBytes(uri)
        if (bytes == null) { avatarStatus = "Could not read image."; return@rememberLauncherForActivityResult }
        avatarBusy = true; avatarStatus = null
        vm.uploadAvatar(bytes, "avatar.jpg") { err ->
            avatarBusy = false
            avatarStatus = err ?: "Photo updated."
        }
    }
    val signaturePicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        val bytes = readBytes(uri)
        if (bytes == null) { signatureStatus = "Could not read image."; return@rememberLauncherForActivityResult }
        signatureBusy = true; signatureStatus = null
        vm.uploadSignature(bytes, "signature.png") { err ->
            signatureBusy = false
            signatureStatus = err ?: "Signature updated."
        }
    }

    LaunchedEffect(Unit) { vm.loadProfile() }
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.md)) {
        Text("Profile", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(profile, onRetry = vm::loadProfile) { p ->
            CcCard(Modifier.fillMaxWidth()) {
                ProfileRow("Name", p.name)
                ProfileRow("Phone", p.phone)
                ProfileRow("Email", p.email)
                ProfileRow("Specialty", p.spec)
                ProfileRow("BMDC", p.bmdc)
                ProfileRow("Clinic", p.clinicName)
                p.bio?.let {
                    Text("Bio", style = MaterialTheme.typography.bodySmall, color = cc.muted)
                    Text(it, style = MaterialTheme.typography.bodyMedium, color = cc.text)
                }
            }
        }
        CcCard(Modifier.fillMaxWidth()) {
            Text("Photo & signature", style = MaterialTheme.typography.titleSmall, color = cc.heading, fontWeight = FontWeight.SemiBold)
            Text("Used on your profile and prescription letterhead.", style = MaterialTheme.typography.bodySmall, color = cc.muted)
            Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                CcButton(
                    if (avatarBusy) "…" else "Change photo",
                    { avatarPicker.launch("image/*") },
                    Modifier.weight(1f),
                    variant = CcButtonVariant.SOFT,
                    enabled = !avatarBusy,
                )
                CcButton(
                    if (signatureBusy) "…" else "Upload signature",
                    { signaturePicker.launch("image/*") },
                    Modifier.weight(1f),
                    variant = CcButtonVariant.SOFT,
                    enabled = !signatureBusy,
                )
            }
            avatarStatus?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = if (it == "Photo updated.") cc.success else cc.danger) }
            signatureStatus?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = if (it == "Signature updated.") cc.success else cc.danger) }
        }
    }
}

@Composable
private fun ProfileRow(label: String, value: String?) {
    value ?: return
    val cc = LocalCcColors.current
    Column {
        Text(label, style = MaterialTheme.typography.bodySmall, color = cc.muted)
        Text(value, style = MaterialTheme.typography.bodyMedium, color = cc.heading)
        HorizontalDivider()
    }
}

// --- AI clinical assistant ---

@Composable
fun DoctorAiChatScreen(vm: DoctorViewModel, modifier: Modifier = Modifier) {
    val messages by vm.chatMessages.collectAsStateWithLifecycle()
    val busy by vm.chatBusy.collectAsStateWithLifecycle()
    val error by vm.chatError.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    var input by remember { mutableStateOf("") }
    val listState = rememberLazyListState()

    LaunchedEffect(messages.size) {
        if (messages.isNotEmpty()) listState.animateScrollToItem(messages.lastIndex)
    }

    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text("AI assistant", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
            if (messages.isNotEmpty()) {
                TextButton(onClick = vm::clearChat) { Text("Clear") }
            }
        }
        Text(
            "Clinical reference only. Always confirm with your own judgement before acting on any lab value.",
            style = MaterialTheme.typography.bodySmall,
            color = cc.muted,
        )
        if (messages.isEmpty()) {
            Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                Text(
                    "Ask about a diagnosis, drug interaction, or how to summarise a case.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = cc.muted,
                )
            }
        } else {
            LazyColumn(
                modifier = Modifier.weight(1f).fillMaxWidth(),
                state = listState,
                verticalArrangement = Arrangement.spacedBy(CcSpacing.sm),
            ) {
                items(messages) { ChatBubble(it) }
                if (busy) item { ChatBubble(AiChatMessage("assistant", "…")) }
            }
        }
        error?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.danger) }
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
            Box(Modifier.weight(1f)) {
                CcTextField(input, { input = it }, "Ask the AI assistant…")
            }
            CcButton(
                if (busy) "…" else "Send",
                {
                    vm.sendChatMessage(input)
                    input = ""
                },
                variant = CcButtonVariant.PRIMARY,
                enabled = !busy && input.trim().isNotEmpty(),
            )
        }
    }
}

@Composable
private fun ChatBubble(m: AiChatMessage) {
    val cc = LocalCcColors.current
    val isUser = m.role == "user"
    Row(Modifier.fillMaxWidth(), horizontalArrangement = if (isUser) Arrangement.End else Arrangement.Start) {
        Box(Modifier.fillMaxWidth(0.85f)) {
            CcCard(Modifier.fillMaxWidth()) {
                Text(
                    if (isUser) "You" else "AI assistant",
                    style = MaterialTheme.typography.labelSmall,
                    color = if (isUser) cc.primary else cc.muted,
                    fontWeight = FontWeight.SemiBold,
                )
                Text(m.content, style = MaterialTheme.typography.bodyMedium, color = cc.text)
            }
        }
    }
}
