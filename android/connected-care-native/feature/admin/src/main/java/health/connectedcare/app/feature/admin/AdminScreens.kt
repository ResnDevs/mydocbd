package health.connectedcare.app.feature.admin

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.ui.Alignment
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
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
import health.connectedcare.app.model.AdminDoctor
import health.connectedcare.app.model.DoctorAppointment
import health.connectedcare.app.model.Kpi
import health.connectedcare.app.model.PatientListItem
import health.connectedcare.app.ui.AsyncContent

@Composable
fun AdminHomeScreen(vm: AdminViewModel, modifier: Modifier = Modifier) {
    val dash by vm.dashboard.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.md)) {
        AsyncContent(dash, onRetry = vm::refreshAll) { d ->
            Text(d.title ?: "Overview", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
            d.subtitle?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.muted) }
            d.kpis.chunked(2).forEach { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                    row.forEach { KpiTile(it, Modifier.weight(1f)) }
                    if (row.size == 1) Spacer(Modifier.weight(1f))
                }
            }
            if (d.topDoctors.isNotEmpty()) {
                Text("Top doctors", style = MaterialTheme.typography.titleMedium, color = cc.heading)
                d.topDoctors.forEach { t ->
                    CcCard(Modifier.fillMaxWidth()) {
                        Text(t.name ?: "—", style = MaterialTheme.typography.bodyMedium, color = cc.heading)
                        Text(
                            listOfNotNull(t.specialty, t.branch, "${t.patientCount} Rx").joinToString(" · "),
                            style = MaterialTheme.typography.bodySmall, color = cc.muted,
                        )
                    }
                }
            }
            if (d.recentActivity.isNotEmpty()) {
                Text("Recent activity", style = MaterialTheme.typography.titleMedium, color = cc.heading)
                d.recentActivity.take(6).forEach { a ->
                    Text(
                        "${a.actor ?: ""} ${a.action ?: ""} · ${a.timeAgo ?: ""}",
                        style = MaterialTheme.typography.bodySmall, color = cc.muted,
                    )
                }
            }
        }
    }
}

@Composable
private fun KpiTile(k: Kpi, modifier: Modifier = Modifier) {
    val cc = LocalCcColors.current
    CcCard(modifier) {
        Text(k.value.toString(), style = MaterialTheme.typography.displaySmall, color = cc.primary)
        Text(k.label, style = MaterialTheme.typography.bodySmall, color = cc.muted)
    }
}

@Composable
fun AdminPatientsScreen(vm: AdminViewModel, modifier: Modifier = Modifier) {
    val patients by vm.patients.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    var query by remember { mutableStateOf("") }
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Patients", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        CcTextField(query, { query = it }, "Search patients")
        AsyncContent(patients, onRetry = vm::refreshAll) { list ->
            val filtered = if (query.isBlank()) list else list.filter { it.name.contains(query, true) || it.phone?.contains(query) == true }
            if (filtered.isEmpty()) Text("No patients.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            else LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                items(filtered, key = { it.id }) { PatientRow(it) }
            }
        }
    }
}

@Composable
private fun PatientRow(p: PatientListItem) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Text(p.name, style = MaterialTheme.typography.titleMedium, color = cc.heading, fontWeight = FontWeight.SemiBold)
        Text(
            listOfNotNull(p.age?.let { "Age $it" }, p.sex, p.blood?.let { "Blood $it" }, p.phone).joinToString(" · "),
            style = MaterialTheme.typography.bodySmall, color = cc.muted,
        )
    }
}

@Composable
fun AdminDoctorsScreen(vm: AdminViewModel, modifier: Modifier = Modifier) {
    val doctors by vm.doctors.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Doctors", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(doctors, onRetry = vm::refreshAll) { list ->
            if (list.isEmpty()) Text("No doctors.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            else LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                items(list, key = { it.id }) { DoctorRow(it) }
            }
        }
    }
}

@Composable
private fun DoctorRow(d: AdminDoctor) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
            Column(Modifier.weight(1f)) {
                Text(d.name ?: "Doctor", style = MaterialTheme.typography.titleMedium, color = cc.heading, fontWeight = FontWeight.SemiBold)
                Text(
                    listOfNotNull(d.spec, d.chambers.firstOrNull()?.name, "${d.assistantCount} assistant(s)").joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall, color = cc.muted,
                )
            }
            val sub = d.subscription
            Text(
                sub?.status ?: "—",
                style = MaterialTheme.typography.bodySmall,
                color = if (sub?.active == true) cc.success else cc.muted,
            )
        }
    }
}

@Composable
fun AdminVisitsScreen(vm: AdminViewModel, modifier: Modifier = Modifier) {
    val appts by vm.appointments.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Appointments", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(appts, onRetry = vm::refreshAll) { list ->
            if (list.isEmpty()) Text("No appointments.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            else LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                items(list, key = { it.id }) { VisitRow(it) }
            }
        }
    }
}

@Composable
private fun VisitRow(a: DoctorAppointment) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Text(a.name ?: "Patient", style = MaterialTheme.typography.titleMedium, color = cc.heading)
        Text(listOfNotNull(a.type, a.status, a.meta).joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = cc.muted)
    }
}

@Composable
fun AdminMoreScreen(onLogout: () -> Unit, onNav: (String) -> Unit, modifier: Modifier = Modifier) {
    val cc = LocalCcColors.current
    val items = listOf(
        Triple("analytics", "Analytics", "Prescriptions & revenue stats"),
        Triple("staff", "Staff", "Manage assistants & front desk"),
        Triple("chambers", "Chambers", "Clinic chamber management"),
        Triple("drugs", "Drug catalog", "Browse & manage drug database"),
        Triple("payments", "Payments", "Payment transactions"),
        Triple("audit", "Audit log", "System activity log"),
        Triple("messages", "Messages", "Inbox & communication"),
        Triple("prescriptions", "Prescriptions", "All prescriptions in org"),
        Triple("loginlogs", "Login history", "Staff login audit trail"),
        Triple("blood", "Blood support", "Donors & emergency requests"),
        Triple("billing", "Billing", "Subscription & plans"),
        Triple("settings", "Settings", "Password & preferences"),
        Triple("faq", "FAQ", "Frequently asked questions"),
    )
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.md)) {
        Text("More", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        Column(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
            items.forEach { (route, title, desc) ->
                CcCard(Modifier.fillMaxWidth()) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(title, style = MaterialTheme.typography.titleSmall, color = cc.heading)
                            Text(desc, style = MaterialTheme.typography.bodySmall, color = cc.muted)
                        }
                        CcButton("Open", { onNav(route) }, size = CcButtonSize.SM, variant = CcButtonVariant.GHOST)
                    }
                }
            }
        }
        CcButton("Sign out", onLogout, Modifier.fillMaxWidth(), variant = CcButtonVariant.GHOST)
    }
}
