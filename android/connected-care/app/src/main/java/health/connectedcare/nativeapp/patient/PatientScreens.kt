package health.connectedcare.nativeapp.patient

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import health.connectedcare.nativeapp.data.patient.Medicine
import health.connectedcare.nativeapp.designsystem.CcAvatar
import health.connectedcare.nativeapp.designsystem.CcCard
import health.connectedcare.nativeapp.designsystem.CcColor
import health.connectedcare.nativeapp.designsystem.CcStatusPill

@Composable
private fun PScreenState(loading: Boolean, error: String?, content: @Composable () -> Unit) {
    when {
        loading -> Box(Modifier.fillMaxSize(), Alignment.Center) { CircularProgressIndicator() }
        error != null -> Box(Modifier.fillMaxSize().padding(24.dp), Alignment.Center) { Text(error, color = CcColor.ErrorRed) }
        else -> content()
    }
}

@Composable
private fun PSectionTitle(text: String) {
    Text(text, fontSize = 18.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(vertical = 8.dp))
}

private fun statusColor(status: String?) = when (status?.lowercase()) {
    "confirmed", "with_doctor", "active" -> CcColor.Mint
    "cancelled" -> CcColor.Pink
    "pending", "waiting" -> CcColor.Orange
    else -> CcColor.Blue
}

// ---------- Home ----------

@Composable
fun PatientHomeScreen(vm: HomeViewModel) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.load() }
    PScreenState(ui.loading, ui.error) {
        LazyColumn(Modifier.fillMaxSize().padding(16.dp)) {
            item {
                val p = ui.profile
                CcCard(Modifier.fillMaxWidth()) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CcAvatar(p?.name ?: "?", size = 56.dp)
                        Spacer(Modifier.width(16.dp))
                        Column {
                            Text(p?.name ?: "", fontWeight = FontWeight.Bold, fontSize = 18.sp)
                            Text(listOfNotNull(p?.age?.let { "${it}y" }, p?.sex, p?.blood).joinToString(" · "), color = CcColor.TextSecondary)
                            p?.phone?.let { Text(it, color = CcColor.TextSecondary, fontSize = 13.sp) }
                        }
                    }
                }
            }
            ui.queue?.takeIf { it.inQueue }?.let { q ->
                item {
                    PSectionTitle("Your queue")
                    CcCard(Modifier.fillMaxWidth()) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text("Token ${q.token ?: "-"}", fontWeight = FontWeight.SemiBold)
                                Text(listOfNotNull(q.chamber, q.position?.let { "Position $it" }, q.etaLabel).joinToString(" · "), color = CcColor.TextSecondary, fontSize = 13.sp)
                            }
                            q.status?.let { CcStatusPill(text = it, color = statusColor(it)) }
                        }
                    }
                }
            }
            item {
                PSectionTitle("Next appointment")
                val a = ui.nextAppointment
                CcCard(Modifier.fillMaxWidth()) {
                    if (a == null) Text("No upcoming appointments.") else Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(a.chamber ?: "Appointment", fontWeight = FontWeight.Medium)
                            a.slotAt?.let { Text(it, color = CcColor.TextSecondary, fontSize = 13.sp) }
                        }
                        a.status?.let { CcStatusPill(text = it, color = statusColor(it)) }
                    }
                }
            }
            item { PSectionTitle("Today's medicines") }
            if (ui.medicines.isEmpty()) item { Text("No medicines scheduled.", color = CcColor.TextSecondary) }
            items(ui.medicines) { m -> MedicineRow(m) }
        }
    }
}

@Composable
private fun MedicineRow(m: Medicine, onMarkTaken: (() -> Unit)? = null) {
    CcCard(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(m.name, fontWeight = FontWeight.Medium)
                Text(listOfNotNull(m.generic, m.strength, m.`when`).joinToString(" · "), color = CcColor.TextSecondary, fontSize = 13.sp)
            }
            if (m.taken) {
                CcStatusPill(text = "Taken", color = CcColor.Mint)
            } else if (onMarkTaken != null) {
                OutlinedButton(onClick = onMarkTaken) { Text("Mark taken") }
            } else {
                CcStatusPill(text = "Due", color = CcColor.Orange)
            }
        }
    }
}

// ---------- Medicines ----------

@Composable
fun PatientMedicinesScreen(vm: MedicinesViewModel) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.load() }
    PScreenState(ui.loading, ui.error) {
        val taken = ui.medicines.count { it.taken }
        LazyColumn(Modifier.fillMaxSize().padding(16.dp)) {
            item { Text("$taken of ${ui.medicines.size} doses taken today", color = CcColor.TextSecondary, modifier = Modifier.padding(bottom = 8.dp)) }
            listOf("morning" to "Morning", "noon" to "Noon", "night" to "Night").forEach { (key, label) ->
                val group = ui.medicines.filter { it.timeOfDay?.lowercase() == key }
                if (group.isNotEmpty()) {
                    item { PSectionTitle(label) }
                    items(group) { m -> MedicineRow(m, onMarkTaken = { vm.markTaken(m.id) }) }
                }
            }
            val ungrouped = ui.medicines.filter { it.timeOfDay?.lowercase() !in listOf("morning", "noon", "night") }
            if (ungrouped.isNotEmpty()) {
                item { PSectionTitle("Other") }
                items(ungrouped) { m -> MedicineRow(m, onMarkTaken = { vm.markTaken(m.id) }) }
            }
            if (ui.medicines.isEmpty()) item { Text("No medicines scheduled.", color = CcColor.TextSecondary) }
        }
    }
}

// ---------- Prescriptions ----------

@Composable
fun PatientPrescriptionsScreen(vm: PatientPrescriptionsViewModel) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.load() }
    PScreenState(ui.loading, ui.error) {
        LazyColumn(Modifier.fillMaxSize().padding(16.dp)) {
            if (ui.prescriptions.isEmpty()) item { Text("No prescriptions yet.", color = CcColor.TextSecondary) }
            items(ui.prescriptions) { rx ->
                var expanded by remember { mutableStateOf(false) }
                CcCard(Modifier.fillMaxWidth().padding(vertical = 4.dp).clickable { expanded = !expanded }) {
                    Column {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(rx.doctorName, fontWeight = FontWeight.SemiBold)
                                Text(listOfNotNull(rx.dx, rx.issuedAt).joinToString(" · "), color = CcColor.TextSecondary, fontSize = 13.sp)
                            }
                            CcStatusPill(text = if (expanded) "Hide" else "View", color = CcColor.Blue)
                        }
                        if (expanded) {
                            Spacer(Modifier.width(8.dp))
                            rx.lines.forEach { l ->
                                Text("• ${l.name}${l.dose?.let { " — $it" } ?: ""}${l.duration?.let { " · $it" } ?: ""}", fontSize = 14.sp, modifier = Modifier.padding(top = 6.dp))
                            }
                            if (rx.advice.isNotEmpty()) {
                                Text("Advice", fontWeight = FontWeight.Medium, modifier = Modifier.padding(top = 8.dp))
                                rx.advice.forEach { Text("• $it", color = CcColor.TextSecondary, fontSize = 13.sp) }
                            }
                        }
                    }
                }
            }
        }
    }
}

// ---------- Appointments ----------

@Composable
fun PatientAppointmentsScreen(vm: PatientAppointmentsViewModel) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.load() }
    PScreenState(ui.loading, ui.error) {
        LazyColumn(Modifier.fillMaxSize().padding(16.dp)) {
            item { PSectionTitle("Upcoming") }
            if (ui.appointments.isEmpty()) item { Text("No appointments.", color = CcColor.TextSecondary) }
            items(ui.appointments) { a ->
                CcCard(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(a.chamber ?: "Appointment", fontWeight = FontWeight.Medium)
                            Text(listOfNotNull(a.slotAt, a.type).joinToString(" · "), color = CcColor.TextSecondary, fontSize = 13.sp)
                        }
                        a.status?.let { CcStatusPill(text = it, color = statusColor(it), modifier = Modifier.padding(end = 8.dp)) }
                        if (a.status?.lowercase() != "cancelled") {
                            OutlinedButton(onClick = { vm.cancel(a.id) }) { Text("Cancel") }
                        }
                    }
                }
            }
        }
    }
}

// ---------- Profile ----------

@Composable
fun PatientProfileScreen(vm: PatientProfileViewModel) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.load() }
    PScreenState(ui.loading, ui.error) {
        val p = ui.profile ?: return@PScreenState
        Column(Modifier.fillMaxSize().padding(16.dp)) {
            CcCard(Modifier.fillMaxWidth()) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    CcAvatar(p.name, size = 56.dp)
                    Spacer(Modifier.width(16.dp))
                    Column {
                        Text(p.name, fontWeight = FontWeight.Bold, fontSize = 18.sp)
                        Text(listOfNotNull(p.age?.let { "${it}y" }, p.sex, p.blood).joinToString(" · "), color = CcColor.TextSecondary)
                        p.phone?.let { Text(it, color = CcColor.TextSecondary, fontSize = 13.sp) }
                    }
                }
            }
            if (p.conditions.isNotEmpty()) {
                PSectionTitle("Conditions")
                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) {
                    p.conditions.take(4).forEach { CcStatusPill(text = it, color = CcColor.Blue) }
                }
            }
            if (p.allergies.isNotEmpty()) {
                PSectionTitle("Allergies")
                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) {
                    p.allergies.take(4).forEach { CcStatusPill(text = it, color = CcColor.Pink) }
                }
            }
        }
    }
}
