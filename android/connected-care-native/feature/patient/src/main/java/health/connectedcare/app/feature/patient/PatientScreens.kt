package health.connectedcare.app.feature.patient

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
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import health.connectedcare.app.common.CustomTabs
import health.connectedcare.app.designsystem.component.CcAvatar
import health.connectedcare.app.designsystem.component.CcButton
import health.connectedcare.app.designsystem.component.CcButtonSize
import health.connectedcare.app.designsystem.component.CcButtonVariant
import health.connectedcare.app.designsystem.component.CcCard
import health.connectedcare.app.designsystem.component.CcStatusPill
import health.connectedcare.app.designsystem.theme.CcSpacing
import health.connectedcare.app.designsystem.theme.LocalCcColors
import health.connectedcare.app.model.Appointment
import health.connectedcare.app.model.HistoryEvent
import health.connectedcare.app.model.Medicine
import health.connectedcare.app.ui.AsyncContent
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter

private val slotFmt = DateTimeFormatter.ofPattern("dd MMM yyyy · h:mm a")

private fun fmtSlot(iso: String?): String = iso?.let {
    runCatching { OffsetDateTime.parse(it).format(slotFmt) }.getOrDefault(it)
} ?: ""

@Composable
fun PatientHomeScreen(vm: PatientViewModel, modifier: Modifier = Modifier) {
    val profile by vm.profile.collectAsStateWithLifecycle()
    val appts by vm.appointments.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current

    Column(
        modifier = modifier.fillMaxSize().padding(CcSpacing.lg),
        verticalArrangement = Arrangement.spacedBy(CcSpacing.md),
    ) {
        AsyncContent(profile, onRetry = vm::refreshAll) { p ->
            Text("Hello, ${p.name}", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
            Text(
                listOfNotNull(p.blood?.let { "Blood $it" }, p.age?.let { "Age $it" }).joinToString(" · "),
                style = MaterialTheme.typography.bodyMedium,
                color = cc.muted,
            )
        }
        Text("Next visit", style = MaterialTheme.typography.titleMedium, color = cc.heading)
        AsyncContent(appts, onRetry = vm::refreshAll) { list ->
            val next = list.firstOrNull()
            if (next == null) {
                Text("No upcoming appointments.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            } else {
                AppointmentCard(next)
            }
        }
    }
}

@Composable
fun AppointmentsScreen(vm: PatientViewModel, modifier: Modifier = Modifier) {
    val appts by vm.appointments.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Appointments", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(appts, onRetry = vm::refreshAll) { list ->
            if (list.isEmpty()) {
                Text("No confirmed appointments.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            } else {
                LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                    items(list, key = { it.id }) { AppointmentCard(it) }
                }
            }
        }
    }
}

@Composable
private fun AppointmentCard(a: Appointment) {
    val cc = LocalCcColors.current
    val context = LocalContext.current
    CcCard(Modifier.fillMaxWidth()) {
        Text(fmtSlot(a.slotAt), style = MaterialTheme.typography.titleMedium, color = cc.heading)
        Text(
            listOfNotNull(a.chamber, a.type?.replaceFirstChar { it.uppercase() }).joinToString(" · "),
            style = MaterialTheme.typography.bodyMedium,
            color = cc.muted,
        )
        a.status?.let { status ->
            val pillColor = when (status) {
                "confirmed" -> cc.success
                "pending" -> cc.orange
                else -> cc.danger
            }
            CcStatusPill(status, pillColor)
        }
        if (a.initialDiagnosis != null) {
            Text(a.initialDiagnosis!!, style = MaterialTheme.typography.bodySmall, color = cc.text)
        }
        if (a.type == "video" && a.status == "confirmed" && !a.joinUrl.isNullOrBlank()) {
            CcButton(
                "Join video",
                { CustomTabs.open(context, a.joinUrl!!) },
                size = CcButtonSize.SM,
                variant = CcButtonVariant.PRIMARY,
            )
        }
    }
}

@Composable
fun MedicinesScreen(vm: PatientViewModel, modifier: Modifier = Modifier) {
    val meds by vm.medicines.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Medicines", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(meds, onRetry = vm::refreshAll) { list ->
            if (list.isEmpty()) {
                Text("No medicines scheduled.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            } else {
                LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                    items(list, key = { it.id }) { MedicineCard(it, onTaken = { vm.markTaken(it.id) }) }
                }
            }
        }
    }
}

@Composable
private fun MedicineCard(m: Medicine, onTaken: () -> Unit) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Text(m.name, style = MaterialTheme.typography.titleMedium, color = cc.heading, fontWeight = FontWeight.SemiBold)
        Text(
            listOfNotNull(m.strength, m.form, m.`when` ?: m.timeOfDay).joinToString(" · "),
            style = MaterialTheme.typography.bodySmall,
            color = cc.muted,
        )
        if (m.taken) {
            CcStatusPill("Taken today", cc.success)
        } else {
            CcButton("Mark taken", onTaken, size = CcButtonSize.SM, variant = CcButtonVariant.SOFT)
        }
    }
}

@Composable
fun HistoryScreen(vm: PatientViewModel, modifier: Modifier = Modifier) {
    val history by vm.history.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Medical history", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(history, onRetry = vm::refreshAll) { list ->
            if (list.isEmpty()) {
                Text("No history yet.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            } else {
                LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                    items(list, key = { it.id }) { HistoryCard(it) }
                }
            }
        }
    }
}

@Composable
private fun HistoryCard(e: HistoryEvent) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        if (e.doctor != null) {
            Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.sm), verticalAlignment = Alignment.CenterVertically) {
                CcAvatar(e.doctor!!, size = 28.dp)
                Column {
                    Text(e.title ?: e.eventType ?: "Event", style = MaterialTheme.typography.titleMedium, color = cc.heading)
                    Text("Dr. ${e.doctor}", style = MaterialTheme.typography.bodySmall, color = cc.muted)
                }
            }
        } else {
            Text(e.title ?: e.eventType ?: "Event", style = MaterialTheme.typography.titleMedium, color = cc.heading)
        }
        if (e.date != null) Text(e.date!!, style = MaterialTheme.typography.bodySmall, color = cc.muted)
        if (e.description != null) Text(e.description!!, style = MaterialTheme.typography.bodySmall, color = cc.text)
    }
}

// ─── Help / FAQ ───────────────────────────────────────────────────────────────

private val patientHelpItems = listOf(
    "How do I view my prescriptions?" to "Go to History tab to see all past visits and prescriptions.",
    "How do I track my medicines?" to "Tap the Meds tab. Mark each dose as taken when you take it.",
    "How do I see my upcoming appointments?" to "Check the Visits tab for upcoming and past appointments.",
    "How do I update my profile?" to "Go to Profile tab to view and update your details.",
    "How do I share my medical records?" to "Your doctor can generate a share code. Use the web portal to manage shared access.",
    "Who can I contact for support?" to "Contact your clinic directly. Their number appears on your appointment card.",
    "How do I donate blood?" to "Go to Blood Support from the landing screen to register as a donor.",
)

@Composable
fun PatientHelpScreen(modifier: Modifier = Modifier) {
    val cc = LocalCcColors.current
    var expanded by remember { mutableStateOf<String?>(null) }
    Column(
        modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(CcSpacing.lg),
        verticalArrangement = Arrangement.spacedBy(CcSpacing.sm),
    ) {
        Text("Help & FAQ", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        Text("Common questions about using Connected Care", style = MaterialTheme.typography.bodySmall, color = cc.muted)
        patientHelpItems.forEach { (q, a) ->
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
