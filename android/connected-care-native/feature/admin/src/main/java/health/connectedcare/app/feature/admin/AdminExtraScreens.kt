package health.connectedcare.app.feature.admin

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import health.connectedcare.app.common.Async
import health.connectedcare.app.designsystem.component.CcButton
import health.connectedcare.app.designsystem.component.CcButtonSize
import health.connectedcare.app.designsystem.component.CcButtonVariant
import health.connectedcare.app.designsystem.component.CcCard
import health.connectedcare.app.designsystem.component.CcTextField
import health.connectedcare.app.designsystem.theme.CcSpacing
import health.connectedcare.app.designsystem.theme.LocalCcColors
import health.connectedcare.app.model.AdminPrescription
import health.connectedcare.app.model.AuditEntry
import health.connectedcare.app.model.BloodDonorAdmin
import health.connectedcare.app.model.BloodRequest
import health.connectedcare.app.ui.AsyncContent

// ─── Prescriptions ────────────────────────────────────────────────────────────

@Composable
fun AdminPrescriptionsScreen(vm: AdminViewModel, modifier: Modifier = Modifier) {
    val prescriptions by vm.prescriptions.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    LaunchedEffect(Unit) { vm.loadPrescriptions() }
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Prescriptions", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(prescriptions, onRetry = vm::loadPrescriptions) { list ->
            if (list.isEmpty()) {
                Text("No prescriptions found.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            } else {
                LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                    items(list, key = { it.id }) { PrescriptionRow(it) }
                }
            }
        }
    }
}

@Composable
private fun PrescriptionRow(p: AdminPrescription) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Column(Modifier.weight(1f)) {
                Text(p.patientName ?: "Patient", style = MaterialTheme.typography.titleSmall, color = cc.heading, fontWeight = FontWeight.SemiBold)
                Text("Dr. ${p.doctorName ?: "—"}", style = MaterialTheme.typography.bodySmall, color = cc.muted)
                p.issuedAt?.take(10)?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.muted) }
            }
            Column {
                Text("${p.medicationCount} meds", style = MaterialTheme.typography.bodySmall, color = cc.primary)
                p.status?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.muted) }
            }
        }
    }
}

// ─── Login Logs ───────────────────────────────────────────────────────────────

@Composable
fun AdminLoginLogsScreen(vm: AdminViewModel, modifier: Modifier = Modifier) {
    val logs by vm.loginLogs.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    LaunchedEffect(Unit) { vm.loadLoginLogs() }
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Login history", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(logs, onRetry = vm::loadLoginLogs) { list ->
            if (list.isEmpty()) {
                Text("No login events found.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            } else {
                LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                    items(list, key = { it.id }) { LogRow(it) }
                }
            }
        }
    }
}

@Composable
private fun LogRow(e: AuditEntry) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Column(Modifier.weight(1f)) {
                Text(e.actor ?: "Unknown", style = MaterialTheme.typography.bodyMedium, color = cc.heading)
                Text(listOfNotNull(e.role, e.ip, e.createdAt?.take(16)?.replace('T', ' ')).joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall, color = cc.muted)
            }
            Text(e.action ?: "", style = MaterialTheme.typography.bodySmall, color = cc.primary)
        }
    }
}

// ─── Blood ────────────────────────────────────────────────────────────────────

@Composable
fun AdminBloodScreen(vm: AdminViewModel, modifier: Modifier = Modifier) {
    val cc = LocalCcColors.current
    var tab by rememberSaveable { mutableIntStateOf(0) }
    val donors by vm.bloodDonors.collectAsStateWithLifecycle()
    val requests by vm.bloodRequests.collectAsStateWithLifecycle()
    LaunchedEffect(Unit) { vm.loadBloodDonors(); vm.loadBloodRequests() }

    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Blood support", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        TabRow(selectedTabIndex = tab) {
            Tab(selected = tab == 0, onClick = { tab = 0 }, text = { Text("Donors") })
            Tab(selected = tab == 1, onClick = { tab = 1 }, text = { Text("Requests") })
        }
        if (tab == 0) {
            AsyncContent(donors, onRetry = vm::loadBloodDonors) { list ->
                if (list.isEmpty()) Text("No donors.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
                else LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                    items(list, key = { it.id }) { DonorRow(it) }
                }
            }
        } else {
            AsyncContent(requests, onRetry = vm::loadBloodRequests) { list ->
                if (list.isEmpty()) Text("No requests.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
                else LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                    items(list, key = { it.id }) { RequestRow(it, vm) }
                }
            }
        }
    }
}

@Composable
private fun DonorRow(d: BloodDonorAdmin) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Column(Modifier.weight(1f)) {
                Text(d.name, style = MaterialTheme.typography.titleSmall, color = cc.heading, fontWeight = FontWeight.SemiBold)
                listOfNotNull(d.district, d.availability).joinToString(" · ")
                    .takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.muted) }
            }
            Text(d.bloodGroup, style = MaterialTheme.typography.titleMedium, color = cc.danger, fontWeight = FontWeight.Bold)
        }
    }
}

@Composable
private fun RequestRow(r: BloodRequest, vm: AdminViewModel) {
    val cc = LocalCcColors.current
    var updating by remember { mutableStateOf(false) }
    CcCard(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Column(Modifier.weight(1f)) {
                Text(r.patientName ?: "Patient", style = MaterialTheme.typography.titleSmall, color = cc.heading, fontWeight = FontWeight.SemiBold)
                Text("${r.bloodGroup ?: "?"} · ${r.bagsNeeded} bags · ${r.hospitalName ?: ""}",
                    style = MaterialTheme.typography.bodySmall, color = cc.muted)
                r.createdAt?.take(10)?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.muted) }
            }
            Column {
                Text(r.status ?: "pending",
                    style = MaterialTheme.typography.bodySmall,
                    color = when (r.status) {
                        "fulfilled" -> cc.success
                        "rejected" -> cc.danger
                        else -> cc.primary
                    })
                if (r.status == "pending" || r.status == null) {
                    CcButton(if (updating) "…" else "Approve", onClick = {
                        updating = true
                        vm.updateBloodRequest(r.id, "approved") { updating = false }
                    }, size = CcButtonSize.SM, variant = CcButtonVariant.SOFT)
                }
            }
        }
    }
}

// ─── Billing ──────────────────────────────────────────────────────────────────

@Composable
fun AdminBillingScreen(vm: AdminViewModel, modifier: Modifier = Modifier) {
    val status by vm.billingStatus.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    LaunchedEffect(Unit) { vm.loadBillingStatus() }
    Column(
        modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(CcSpacing.lg),
        verticalArrangement = Arrangement.spacedBy(CcSpacing.md),
    ) {
        Text("Billing", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(status, onRetry = vm::loadBillingStatus) { s ->
            CcCard(Modifier.fillMaxWidth()) {
                s.planName?.let { Text(it, style = MaterialTheme.typography.titleSmall, color = cc.heading, fontWeight = FontWeight.SemiBold) }
                s.seats?.let { seats ->
                    Text("Seats: ${s.usedSeats ?: 0} / $seats", style = MaterialTheme.typography.bodyMedium, color = cc.text)
                }
                s.monthlyAmountBdt?.let { Text("৳ ${it.toLong()}/month", style = MaterialTheme.typography.bodyMedium, color = cc.text) }
                s.renewsAt?.let { Text("Renews: $it", style = MaterialTheme.typography.bodySmall, color = cc.muted) }
                Text(if (s.active) "Active" else "Inactive", style = MaterialTheme.typography.bodySmall,
                    color = if (s.active) cc.success else cc.danger)
            }
            CcCard(Modifier.fillMaxWidth()) {
                Text("Manage billing on the web portal for plan changes, seat adjustments, and invoice downloads.",
                    style = MaterialTheme.typography.bodySmall, color = cc.muted)
            }
        }
    }
}

// ─── Settings ─────────────────────────────────────────────────────────────────

@Composable
fun AdminSettingsScreen(vm: AdminViewModel, modifier: Modifier = Modifier) {
    val cc = LocalCcColors.current
    var currentPw by rememberSaveable { mutableStateOf("") }
    var newPw by rememberSaveable { mutableStateOf("") }
    var confirmPw by rememberSaveable { mutableStateOf("") }
    var pwMsg by remember { mutableStateOf<String?>(null) }
    var loading by remember { mutableStateOf(false) }

    Column(
        modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(CcSpacing.lg),
        verticalArrangement = Arrangement.spacedBy(CcSpacing.lg),
    ) {
        Text("Settings", style = MaterialTheme.typography.headlineLarge, color = cc.heading)

        Text("Change password", style = MaterialTheme.typography.titleMedium, color = cc.heading)
        CcCard(Modifier.fillMaxWidth()) {
            CcTextField(currentPw, { currentPw = it }, "Current password", isPassword = true)
            CcTextField(newPw, { newPw = it }, "New password", isPassword = true)
            CcTextField(confirmPw, { confirmPw = it }, "Confirm new password", isPassword = true)
            pwMsg?.let { msg ->
                Text(msg, style = MaterialTheme.typography.bodySmall,
                    color = if (msg.startsWith("✓")) cc.success else cc.danger)
            }
            CcButton(
                if (loading) "Saving…" else "Change password",
                onClick = {
                    if (newPw != confirmPw) { pwMsg = "Passwords do not match"; return@CcButton }
                    if (newPw.length < 6) { pwMsg = "Password must be at least 6 characters"; return@CcButton }
                    loading = true; pwMsg = null
                    vm.changePassword(currentPw, newPw) { err ->
                        loading = false
                        pwMsg = if (err == null) "✓ Password changed" else err
                        if (err == null) { currentPw = ""; newPw = ""; confirmPw = "" }
                    }
                },
                modifier = Modifier.fillMaxWidth(),
            )
        }
    }
}

// ─── FAQ ──────────────────────────────────────────────────────────────────────

private val adminFaqItems = listOf(
    "How do I add a doctor?" to "Go to More > Staff. Doctor management for your org is done from the web portal.",
    "How do I view prescriptions?" to "Go to More > Prescriptions to see all prescriptions issued in your clinic.",
    "How do I manage chambers?" to "Go to More > Chambers for a list of clinic chambers.",
    "How do I export data?" to "Use the web portal at your connected-care.app domain for CSV/Excel exports.",
    "How do I manage blood donors?" to "Go to More > Blood support to see donors and requests.",
    "How do I view the audit log?" to "Go to More > Audit log to see all staff activity with actor and IP.",
    "How do I change a payment status?" to "Payment status is managed via the web portal or the payment gateway directly.",
)

@Composable
fun AdminFaqScreen(modifier: Modifier = Modifier) {
    val cc = LocalCcColors.current
    var expanded by remember { mutableStateOf<String?>(null) }
    Column(
        modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(CcSpacing.lg),
        verticalArrangement = Arrangement.spacedBy(CcSpacing.sm),
    ) {
        Text("FAQ", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        adminFaqItems.forEach { (q, a) ->
            CcCard(Modifier.fillMaxWidth().clickable { expanded = if (expanded == q) null else q }) {
                Text(q, style = MaterialTheme.typography.titleSmall, color = cc.heading, fontWeight = FontWeight.SemiBold)
                if (expanded == q) {
                    HorizontalDivider()
                    Text(a, style = MaterialTheme.typography.bodyMedium, color = cc.text)
                }
            }
        }
    }
}
