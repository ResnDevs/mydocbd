package health.connectedcare.app.feature.assistant

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import health.connectedcare.app.designsystem.component.CcButton
import health.connectedcare.app.designsystem.component.CcButtonVariant
import health.connectedcare.app.designsystem.component.CcCard
import health.connectedcare.app.designsystem.component.CcTextField
import health.connectedcare.app.designsystem.theme.CcShape
import health.connectedcare.app.designsystem.theme.CcSpacing
import health.connectedcare.app.designsystem.theme.LocalCcColors
import health.connectedcare.app.model.CreatePatientRequest
import health.connectedcare.app.model.DoctorAppointment
import health.connectedcare.app.model.Kpi
import health.connectedcare.app.model.PatientListItem
import health.connectedcare.app.ui.AsyncContent
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter

private val bloodGroups = listOf("A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-")
private val tFmt = DateTimeFormatter.ofPattern("dd MMM · h:mm a")
private fun fmt(iso: String?) = iso?.let { runCatching { OffsetDateTime.parse(it).format(tFmt) }.getOrDefault(it) } ?: ""

@Composable
fun AssistantHomeScreen(vm: AssistantViewModel, modifier: Modifier = Modifier) {
    val dash by vm.dashboard.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.md)) {
        Text("Front desk", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(dash, onRetry = vm::refreshAll) { d ->
            d.kpis.chunked(2).forEach { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                    row.forEach { KpiTile(it, Modifier.weight(1f)) }
                    if (row.size == 1) Spacer(Modifier.weight(1f))
                }
            }
            if (d.kpis.isEmpty()) Text("No desk metrics yet.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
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
fun AssistantPatientsScreen(vm: AssistantViewModel, modifier: Modifier = Modifier) {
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
            style = MaterialTheme.typography.bodySmall,
            color = cc.muted,
        )
    }
}

@Composable
fun AssistantVisitsScreen(vm: AssistantViewModel, modifier: Modifier = Modifier) {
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
        Text(listOfNotNull(fmt(a.time), a.type, a.status).joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = cc.muted)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RegisterPatientScreen(vm: AssistantViewModel, modifier: Modifier = Modifier) {
    val cc = LocalCcColors.current
    var name by rememberSaveableStr()
    var phone by rememberSaveableStr()
    var age by rememberSaveableStr()
    var sex by remember { mutableStateOf("M") }
    var blood by remember { mutableStateOf("O+") }
    var message by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var expanded by remember { mutableStateOf(false) }

    Column(
        modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(CcSpacing.lg),
        verticalArrangement = Arrangement.spacedBy(CcSpacing.sm),
    ) {
        Text("Register patient", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        CcTextField(name, { name = it }, "Full name")
        CcTextField(phone, { phone = it }, "Mobile", keyboardType = KeyboardType.Phone)
        CcTextField(age, { age = it.filter { c -> c.isDigit() }.take(3) }, "Age", keyboardType = KeyboardType.Number)
        Text("Sex", style = MaterialTheme.typography.bodySmall, color = cc.muted)
        Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
            CcButton("Male", { sex = "M" }, Modifier.weight(1f), variant = if (sex == "M") CcButtonVariant.PRIMARY else CcButtonVariant.GHOST)
            CcButton("Female", { sex = "F" }, Modifier.weight(1f), variant = if (sex == "F") CcButtonVariant.PRIMARY else CcButtonVariant.GHOST)
        }
        ExposedDropdownMenuBox(expanded = expanded, onExpandedChange = { expanded = it }) {
            OutlinedTextField(
                value = blood, onValueChange = {}, readOnly = true, label = { Text("Blood group") },
                trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded) },
                shape = CcShape.input, modifier = Modifier.fillMaxWidth().menuAnchor(),
            )
            ExposedDropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
                bloodGroups.forEach { g -> DropdownMenuItem(text = { Text(g) }, onClick = { blood = g; expanded = false }) }
            }
        }
        CcButton("Add patient", {
            val a = age.toIntOrNull()
            if (name.trim().length < 2 || phone.trim().length < 6 || a == null) {
                message = "Enter name, valid mobile and age."
            } else {
                busy = true; message = null
                vm.createPatient(CreatePatientRequest(name.trim(), a, sex, blood, phone.trim())) {
                    busy = false
                    message = it ?: "Patient added."
                    if (it == null) { name = ""; phone = ""; age = "" }
                }
            }
        }, Modifier.fillMaxWidth(), enabled = !busy)
        message?.let { Text(it, color = if (it == "Patient added.") cc.success else cc.danger, style = MaterialTheme.typography.bodySmall) }
    }
}

@Composable
fun AssistantMoreScreen(vm: AssistantViewModel, onLogout: () -> Unit, modifier: Modifier = Modifier) {
    val messages by vm.messages.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    var showMessages by remember { mutableStateOf(false) }

    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.md)) {
        Text("More", style = MaterialTheme.typography.headlineLarge, color = cc.heading)

        CcButton("Messages", {
            vm.loadMessages()
            showMessages = !showMessages
        }, Modifier.fillMaxWidth(), variant = CcButtonVariant.SOFT)

        if (showMessages) {
            AsyncContent(messages, onRetry = vm::loadMessages) { list ->
                if (list.isEmpty()) {
                    Text("No messages.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(CcSpacing.xs)) {
                        list.forEach { m ->
                            CcCard(Modifier.fillMaxWidth()) {
                                m.from?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.muted) }
                                m.subject?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = cc.heading) }
                                m.preview?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.muted, maxLines = 2) }
                            }
                        }
                    }
                }
            }
        }

        CcButton("Sign out", onLogout, Modifier.fillMaxWidth(), variant = CcButtonVariant.GHOST)
    }
}

@Composable
private fun rememberSaveableStr() = androidx.compose.runtime.saveable.rememberSaveable { mutableStateOf("") }
