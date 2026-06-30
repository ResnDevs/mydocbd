package health.connectedcare.app.feature.assistant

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
import health.connectedcare.app.designsystem.component.CcButtonSize
import health.connectedcare.app.designsystem.component.CcButtonVariant
import health.connectedcare.app.designsystem.component.CcCard
import health.connectedcare.app.designsystem.component.CcTextField
import health.connectedcare.app.designsystem.theme.CcSpacing
import health.connectedcare.app.designsystem.theme.LocalCcColors
import health.connectedcare.app.model.DeskInvoice
import health.connectedcare.app.ui.AsyncContent

// ─── Billing ──────────────────────────────────────────────────────────────────

@Composable
fun AssistantBillingScreen(vm: AssistantViewModel, modifier: Modifier = Modifier) {
    val billing by vm.billing.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    LaunchedEffect(Unit) { vm.loadBilling() }
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Billing", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        Text("Today's desk invoices", style = MaterialTheme.typography.bodySmall, color = cc.muted)
        AsyncContent(billing, onRetry = vm::loadBilling) { list ->
            if (list.isEmpty()) {
                Text("No invoices today.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            } else {
                LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                    items(list, key = { it.id }) { InvoiceRow(it, vm) }
                }
            }
        }
    }
}

@Composable
private fun InvoiceRow(inv: DeskInvoice, vm: AssistantViewModel) {
    val cc = LocalCcColors.current
    var marking by remember { mutableStateOf(false) }
    CcCard(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Column(Modifier.weight(1f)) {
                Text(inv.patientName ?: "Patient", style = MaterialTheme.typography.titleSmall, color = cc.heading, fontWeight = FontWeight.SemiBold)
                inv.amountBdt?.let { Text("৳ ${it.toLong()}", style = MaterialTheme.typography.bodyMedium, color = cc.text) }
                inv.createdAt?.take(10)?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.muted) }
            }
            Column {
                Text(if (inv.paid) "Paid" else "Unpaid",
                    style = MaterialTheme.typography.bodySmall,
                    color = if (inv.paid) cc.success else cc.danger)
                if (!inv.paid) {
                    CcButton(
                        if (marking) "…" else "Mark paid",
                        onClick = { marking = true; vm.markPaid(inv.id) { marking = false } },
                        size = CcButtonSize.SM,
                        variant = CcButtonVariant.SOFT,
                    )
                }
            }
        }
    }
}

// ─── Settings ─────────────────────────────────────────────────────────────────

@Composable
fun AssistantSettingsScreen(vm: AssistantViewModel, modifier: Modifier = Modifier) {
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

private val assistantFaqItems = listOf(
    "How do I check in a patient?" to "Go to Queue tab, tap Check in, fill in patient details and tap Submit.",
    "How do I register a new patient?" to "Go to Register tab and fill in the patient's name, mobile, age, sex, and blood group.",
    "How do I view appointments?" to "Go to Visits tab to see all appointments for today and upcoming days.",
    "How do I view billing?" to "Go to More > Billing to see today's desk invoices and mark payments.",
    "How do I send a message to a patient?" to "Patient messaging is currently managed from the web portal.",
    "How do I call the next patient?" to "Go to Queue tab and tap Call next.",
)

@Composable
fun AssistantFaqScreen(modifier: Modifier = Modifier) {
    val cc = LocalCcColors.current
    var expanded by rememberSaveable { mutableStateOf<String?>(null) }
    Column(
        modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(CcSpacing.lg),
        verticalArrangement = Arrangement.spacedBy(CcSpacing.sm),
    ) {
        Text("FAQ", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        assistantFaqItems.forEach { (q, a) ->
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
