package health.connectedcare.app.feature.patient

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import health.connectedcare.app.designsystem.component.CcButton
import health.connectedcare.app.designsystem.component.CcButtonSize
import health.connectedcare.app.designsystem.component.CcButtonVariant
import health.connectedcare.app.designsystem.component.CcCard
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
    CcCard(Modifier.fillMaxWidth()) {
        Text(fmtSlot(a.slotAt), style = MaterialTheme.typography.titleMedium, color = cc.heading)
        Text(
            listOfNotNull(a.chamber, a.type?.replaceFirstChar { it.uppercase() }).joinToString(" · "),
            style = MaterialTheme.typography.bodyMedium,
            color = cc.muted,
        )
        if (a.initialDiagnosis != null) {
            Text(a.initialDiagnosis!!, style = MaterialTheme.typography.bodySmall, color = cc.text)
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
            Text("Taken today", style = MaterialTheme.typography.bodySmall, color = cc.success)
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
        Text(e.title ?: e.eventType ?: "Event", style = MaterialTheme.typography.titleMedium, color = cc.heading)
        if (e.date != null) Text(e.date!!, style = MaterialTheme.typography.bodySmall, color = cc.muted)
        if (e.description != null) Text(e.description!!, style = MaterialTheme.typography.bodySmall, color = cc.text)
        if (e.doctor != null) Text("Dr. ${e.doctor}", style = MaterialTheme.typography.bodySmall, color = cc.muted)
    }
}
