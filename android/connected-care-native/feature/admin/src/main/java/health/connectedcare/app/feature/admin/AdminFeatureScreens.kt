package health.connectedcare.app.feature.admin

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import health.connectedcare.app.designsystem.component.CcCard
import health.connectedcare.app.designsystem.component.CcTextField
import health.connectedcare.app.designsystem.theme.CcSpacing
import health.connectedcare.app.designsystem.theme.LocalCcColors
import health.connectedcare.app.model.AdminChamber
import health.connectedcare.app.model.AuditEntry
import health.connectedcare.app.model.Drug
import health.connectedcare.app.model.MessageThread
import health.connectedcare.app.model.Payment
import health.connectedcare.app.model.StaffMember
import health.connectedcare.app.ui.AsyncContent
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter

private val dtFmt = DateTimeFormatter.ofPattern("dd MMM · h:mm a")
private fun fmtDt(iso: String?) = iso?.let {
    runCatching { OffsetDateTime.parse(it).format(dtFmt) }.getOrDefault(it)
} ?: ""

// --- Analytics ---

@Composable
fun AdminAnalyticsScreen(vm: AdminViewModel, modifier: Modifier = Modifier) {
    val analytics by vm.analytics.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    LaunchedEffect(Unit) { vm.loadAnalytics() }
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.md)) {
        Text("Analytics", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(analytics, onRetry = vm::loadAnalytics) { data ->
            Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                StatTile("Patients", data.totalPatients.toString(), Modifier.weight(1f))
                StatTile("Prescriptions", data.totalPrescriptions.toString(), Modifier.weight(1f))
                StatTile("Revenue ৳", data.totalRevenueBdt.toLong().toString(), Modifier.weight(1f))
            }
            if (data.weeklyVolume.isNotEmpty()) {
                Text("Weekly volume", style = MaterialTheme.typography.titleMedium, color = cc.heading)
                CcCard(Modifier.fillMaxWidth()) {
                    data.weeklyVolume.forEach { bucket ->
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(bucket.label, style = MaterialTheme.typography.bodySmall, color = cc.muted)
                            Text("${bucket.patients}p / ${bucket.prescriptions}rx",
                                style = MaterialTheme.typography.bodySmall, color = cc.heading)
                        }
                        HorizontalDivider()
                    }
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

// --- Staff ---

@Composable
fun AdminStaffScreen(vm: AdminViewModel, modifier: Modifier = Modifier) {
    val staff by vm.staff.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    var query by remember { mutableStateOf("") }
    LaunchedEffect(Unit) { vm.loadStaff() }
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Staff", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        CcTextField(query, { query = it }, "Search staff")
        AsyncContent(staff, onRetry = vm::loadStaff) { list ->
            val filtered = if (query.isBlank()) list
            else list.filter { it.name?.contains(query, true) == true || it.phone?.contains(query) == true }
            if (filtered.isEmpty()) Text("No staff found.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            else LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                items(filtered, key = { it.id }) { StaffCard(it) }
            }
        }
    }
}

@Composable
private fun StaffCard(s: StaffMember) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(s.name ?: "Staff", style = MaterialTheme.typography.titleMedium, color = cc.heading, fontWeight = FontWeight.SemiBold)
                Text(listOfNotNull(s.role, s.phone, s.doctorName).joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall, color = cc.muted)
            }
            Text(if (s.active) "Active" else "Inactive",
                style = MaterialTheme.typography.bodySmall,
                color = if (s.active) cc.success else cc.muted)
        }
    }
}

// --- Chambers ---

@Composable
fun AdminChambersScreen(vm: AdminViewModel, modifier: Modifier = Modifier) {
    val chambers by vm.chambers.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    LaunchedEffect(Unit) { vm.loadChambers() }
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Chambers", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(chambers, onRetry = vm::loadChambers) { list ->
            if (list.isEmpty()) Text("No chambers.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            else LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                items(list, key = { it.id }) { ChamberCard(it) }
            }
        }
    }
}

@Composable
private fun ChamberCard(c: AdminChamber) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(c.name, style = MaterialTheme.typography.titleMedium, color = cc.heading, fontWeight = FontWeight.SemiBold)
                listOfNotNull(c.city, c.address).joinToString(", ").takeIf { it.isNotBlank() }
                    ?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.muted) }
                c.phone?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.muted) }
            }
            Text(if (c.active) "Active" else "Inactive",
                style = MaterialTheme.typography.bodySmall,
                color = if (c.active) cc.success else cc.muted)
        }
    }
}

// --- Drugs ---

@Composable
fun AdminDrugsScreen(vm: AdminViewModel, modifier: Modifier = Modifier) {
    val drugs by vm.drugs.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    var query by remember { mutableStateOf("") }
    LaunchedEffect(Unit) { vm.loadDrugs() }
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Drug catalog", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        CcTextField(query, { query = it }, "Filter drugs")
        AsyncContent(drugs, onRetry = vm::loadDrugs) { list ->
            val filtered = if (query.isBlank()) list
            else list.filter { it.name.contains(query, true) || it.generic?.contains(query, true) == true }
            Text("${filtered.size} drugs", style = MaterialTheme.typography.bodySmall, color = cc.muted)
            LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                items(filtered, key = { it.id }) { DrugCard(it) }
            }
        }
    }
}

@Composable
private fun DrugCard(d: Drug) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Text(d.name, style = MaterialTheme.typography.titleSmall, color = cc.heading, fontWeight = FontWeight.SemiBold)
        Text(listOfNotNull(d.generic, d.strength, d.form, d.manufacturer).joinToString(" · "),
            style = MaterialTheme.typography.bodySmall, color = cc.muted)
        d.priceBdt?.let { Text("৳ $it", style = MaterialTheme.typography.bodySmall, color = cc.text) }
    }
}

// --- Payments ---

@Composable
fun AdminPaymentsScreen(vm: AdminViewModel, modifier: Modifier = Modifier) {
    val payments by vm.payments.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    LaunchedEffect(Unit) { vm.loadPayments() }
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Payments", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(payments, onRetry = vm::loadPayments) { list ->
            if (list.isEmpty()) Text("No payments.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            else LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                items(list, key = { it.id }) { PaymentCard(it) }
            }
        }
    }
}

@Composable
private fun PaymentCard(p: Payment) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("৳ ${p.amount.toLong()}", style = MaterialTheme.typography.titleMedium, color = cc.heading, fontWeight = FontWeight.SemiBold)
                Text(listOfNotNull(p.patientName, p.doctorName, p.gateway, fmtDt(p.createdAt)).joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall, color = cc.muted)
            }
            Text(p.status ?: "—", style = MaterialTheme.typography.bodySmall,
                color = if (p.status == "completed" || p.status == "success") cc.success else cc.muted)
        }
    }
}

// --- Audit ---

@Composable
fun AdminAuditScreen(vm: AdminViewModel, modifier: Modifier = Modifier) {
    val audit by vm.audit.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    LaunchedEffect(Unit) { vm.loadAudit() }
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Audit log", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(audit, onRetry = vm::loadAudit) { list ->
            if (list.isEmpty()) Text("No audit entries.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            else LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                items(list, key = { it.id }) { AuditCard(it) }
            }
        }
    }
}

@Composable
private fun AuditCard(a: AuditEntry) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Text(a.action ?: "Action", style = MaterialTheme.typography.titleSmall, color = cc.heading, fontWeight = FontWeight.SemiBold)
        Text(listOfNotNull(a.actor, a.role, a.ip, fmtDt(a.createdAt)).joinToString(" · "),
            style = MaterialTheme.typography.bodySmall, color = cc.muted)
        a.detail?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.text) }
    }
}

// --- Messages ---

@Composable
fun AdminMessagesScreen(vm: AdminViewModel, modifier: Modifier = Modifier) {
    val messages by vm.messages.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    LaunchedEffect(Unit) { vm.loadMessages() }
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Messages", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(messages, onRetry = vm::loadMessages) { list ->
            if (list.isEmpty()) Text("No messages.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            else LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                items(list, key = { it.id }) { MsgCard(it) }
            }
        }
    }
}

@Composable
private fun MsgCard(m: MessageThread) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        m.from?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.muted) }
        m.subject?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = cc.heading,
            fontWeight = if (m.unread) FontWeight.Bold else FontWeight.Normal) }
        m.preview?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.muted, maxLines = 2) }
    }
}
