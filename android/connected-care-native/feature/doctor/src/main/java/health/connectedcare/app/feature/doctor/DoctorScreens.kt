package health.connectedcare.app.feature.doctor

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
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
import health.connectedcare.app.designsystem.component.CcTextField
import health.connectedcare.app.designsystem.theme.CcSpacing
import health.connectedcare.app.designsystem.theme.LocalCcColors
import health.connectedcare.app.model.DoctorAppointment
import health.connectedcare.app.model.Kpi
import health.connectedcare.app.model.PatientListItem
import health.connectedcare.app.model.QueueEntry
import health.connectedcare.app.ui.AsyncContent
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter

private val visitFmt = DateTimeFormatter.ofPattern("dd MMM · h:mm a")

private fun fmtTime(iso: String?): String = iso?.let {
    runCatching { OffsetDateTime.parse(it).format(visitFmt) }.getOrDefault(it)
} ?: ""

private fun hexOrNull(s: String?): Color? = s?.let {
    runCatching { Color(android.graphics.Color.parseColor(it)) }.getOrNull()
}

@Composable
fun DoctorHomeScreen(vm: DoctorViewModel, modifier: Modifier = Modifier) {
    val dash by vm.dashboard.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.md)) {
        Text("Dashboard", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(dash, onRetry = vm::refreshAll) { d ->
            d.kpis.chunked(2).forEach { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                    row.forEach { KpiTile(it, Modifier.weight(1f)) }
                    if (row.size == 1) androidx.compose.foundation.layout.Spacer(Modifier.weight(1f))
                }
            }
            d.current?.let { c ->
                Text("Now serving", style = MaterialTheme.typography.titleMedium, color = cc.heading)
                QueueRow(c)
            }
            Text("Queue", style = MaterialTheme.typography.titleMedium, color = cc.heading)
            if (d.queuePreview.isEmpty()) Text("Queue is empty.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            else d.queuePreview.forEach { QueueRow(it) }
        }
    }
}

@Composable
private fun KpiTile(k: Kpi, modifier: Modifier = Modifier) {
    val cc = LocalCcColors.current
    CcCard(modifier) {
        Text(k.value.toString(), style = MaterialTheme.typography.displaySmall, color = hexOrNull(k.iconColor) ?: cc.primary)
        Text(k.label, style = MaterialTheme.typography.bodySmall, color = cc.muted)
    }
}

@Composable
private fun QueueRow(e: QueueEntry) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.md), verticalAlignment = Alignment.CenterVertically) {
            CcAvatar(e.name ?: "Patient", size = 32.dp)
            e.token?.let { Text("#$it", style = MaterialTheme.typography.titleMedium, color = cc.primary) }
            Column {
                Text(e.name ?: "Patient", style = MaterialTheme.typography.bodyMedium, color = cc.heading)
                (e.initialDiagnosis ?: e.meta)?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.muted) }
            }
        }
    }
}


@Composable
fun DoctorPatientsScreen(vm: DoctorViewModel, modifier: Modifier = Modifier) {
    val patients by vm.patients.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    var query by remember { mutableStateOf("") }
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Patients", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        CcTextField(query, { query = it }, "Search patients")
        AsyncContent(patients, onRetry = vm::refreshAll) { list ->
            val filtered = if (query.isBlank()) list
            else list.filter { it.name.contains(query, true) || it.phone?.contains(query) == true }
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
        Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.md), verticalAlignment = Alignment.CenterVertically) {
            CcAvatar(p.name)
            Column {
                Text(p.name, style = MaterialTheme.typography.titleMedium, color = cc.heading, fontWeight = FontWeight.SemiBold)
                Text(
                    listOfNotNull(p.age?.let { "Age $it" }, p.sex, p.blood?.let { "Blood $it" }, p.phone).joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall,
                    color = cc.muted,
                )
            }
        }
    }
}

@Composable
fun DoctorVisitsScreen(vm: DoctorViewModel, modifier: Modifier = Modifier) {
    val appts by vm.appointments.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Appointments", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(appts, onRetry = vm::refreshAll) { list ->
            if (list.isEmpty()) Text("No appointments.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            else LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                items(list, key = { it.id }) { VisitRow(it, vm) }
            }
        }
    }
}

@Composable
private fun VisitRow(a: DoctorAppointment, vm: DoctorViewModel) {
    val cc = LocalCcColors.current
    val context = LocalContext.current
    var joining by remember { mutableStateOf(false) }
    var joinError by remember { mutableStateOf<String?>(null) }
    CcCard(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(CcSpacing.md)) {
                CcAvatar(a.name ?: "Patient")
                Column {
                    Text(a.name ?: "Patient", style = MaterialTheme.typography.titleMedium, color = cc.heading)
                    Text(fmtTime(a.time), style = MaterialTheme.typography.bodySmall, color = cc.muted)
                    Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.xs)) {
                        a.status?.let { status ->
                            val pillColor = when (status) {
                                "confirmed" -> cc.success
                                "pending" -> cc.orange
                                else -> cc.danger
                            }
                            CcStatusPill(status, pillColor)
                        }
                        if (a.type == "video") {
                            CcStatusPill("Video", cc.blue)
                        }
                    }
                    (a.initialDiagnosis ?: a.meta)?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.text) }
                }
            }
            if (a.type == "video" && a.status == "confirmed") {
                CcButton(
                    if (joining) "…" else "Join video",
                    {
                        joining = true; joinError = null
                        vm.joinTeleconsult(a.id) { url, err ->
                            joining = false
                            if (url != null) CustomTabs.open(context, url) else joinError = err
                        }
                    },
                    size = CcButtonSize.SM,
                    variant = CcButtonVariant.PRIMARY,
                    enabled = !joining,
                )
            }
        }
        joinError?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.danger) }
    }
}
