package health.connectedcare.app.feature.doctor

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
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import health.connectedcare.app.designsystem.component.CcButton
import health.connectedcare.app.designsystem.component.CcCard
import health.connectedcare.app.designsystem.component.CcTextField
import health.connectedcare.app.designsystem.theme.CcSpacing
import health.connectedcare.app.designsystem.theme.LocalCcColors
import health.connectedcare.app.ui.AsyncContent

// ─── Billing ──────────────────────────────────────────────────────────────────

@Composable
fun DoctorBillingScreen(vm: DoctorViewModel, modifier: Modifier = Modifier) {
    val status by vm.billingStatus.collectAsStateWithLifecycle()
    val payments by vm.billingPayments.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    LaunchedEffect(Unit) { vm.loadBilling() }
    Column(
        modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(CcSpacing.lg),
        verticalArrangement = Arrangement.spacedBy(CcSpacing.md),
    ) {
        Text("Billing", style = MaterialTheme.typography.headlineLarge, color = cc.heading)

        Text("Subscription", style = MaterialTheme.typography.titleMedium, color = cc.heading)
        AsyncContent(status, onRetry = vm::loadBilling) { s ->
            CcCard(Modifier.fillMaxWidth()) {
                s.planName?.let { Text(it, style = MaterialTheme.typography.titleSmall, color = cc.heading, fontWeight = FontWeight.SemiBold) }
                s.renewsAt?.let { Text("Renews: $it", style = MaterialTheme.typography.bodySmall, color = cc.muted) }
                Text(if (s.active) "Active" else "Inactive", style = MaterialTheme.typography.bodySmall,
                    color = if (s.active) cc.success else cc.danger)
            }
        }

        Text("Recent payments", style = MaterialTheme.typography.titleMedium, color = cc.heading)
        AsyncContent(payments, onRetry = vm::loadBilling) { list ->
            if (list.isEmpty()) {
                Text("No payments found.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            } else {
                LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                    items(list, key = { it.id }) { p ->
                        CcCard(Modifier.fillMaxWidth()) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Column(Modifier.weight(1f)) {
                                    p.patientName?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = cc.heading) }
                                    listOfNotNull(p.gateway, p.createdAt?.take(10)).joinToString(" · ")
                                        .takeIf { it.isNotBlank() }
                                        ?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.muted) }
                                }
                                Column {
                                    Text("৳ ${p.amount.toLong()}", style = MaterialTheme.typography.titleSmall,
                                        color = cc.primary, fontWeight = FontWeight.SemiBold)
                                    p.status?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.muted) }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

// ─── Settings ─────────────────────────────────────────────────────────────────

@Composable
fun DoctorSettingsScreen(vm: DoctorViewModel, modifier: Modifier = Modifier) {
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

        Text("Notifications", style = MaterialTheme.typography.titleMedium, color = cc.heading)
        CcCard(Modifier.fillMaxWidth()) {
            Text("Appointment reminders, prescription alerts, and follow-up notifications are managed from the web portal.",
                style = MaterialTheme.typography.bodySmall, color = cc.muted)
        }
    }
}

// ─── FAQ ──────────────────────────────────────────────────────────────────────

private val doctorFaqFallback = listOf(
    "How do I issue a prescription?" to "Go to Queue tab, tap the current patient, then tap Prescribe.",
    "How do I add a chamber?" to "Go to More > Chambers. Chamber creation is managed via the web portal.",
    "How do I invite an assistant?" to "Go to More > Assistants. Send an invite from the web portal.",
    "How do I view analytics?" to "Go to More > Analytics to see weekly prescription and revenue stats.",
    "How do I update my profile?" to "Go to More > Profile to view your profile. Full editing is on the web portal.",
)

@Composable
fun DoctorFaqScreen(vm: DoctorViewModel, modifier: Modifier = Modifier) {
    val faq by vm.faq.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    LaunchedEffect(Unit) { vm.loadFaq() }
    var expanded by rememberSaveable { mutableStateOf<String?>(null) }

    Column(
        modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(CcSpacing.lg),
        verticalArrangement = Arrangement.spacedBy(CcSpacing.sm),
    ) {
        Text("FAQ", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        Text("Frequently asked questions", style = MaterialTheme.typography.bodySmall, color = cc.muted)

        val items = (faq as? health.connectedcare.app.common.Async.Success)
            ?.data?.items?.map { it.question to it.answer }
            ?: doctorFaqFallback
        items.forEach { (q, a) ->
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
