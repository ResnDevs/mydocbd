package health.connectedcare.nativeapp.doctor

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import health.connectedcare.nativeapp.data.doctor.RecordVitalsBody
import health.connectedcare.nativeapp.designsystem.CcAvatar
import health.connectedcare.nativeapp.designsystem.CcCard
import health.connectedcare.nativeapp.designsystem.CcColor
import health.connectedcare.nativeapp.designsystem.CcStatTile
import health.connectedcare.nativeapp.designsystem.CcStatusPill

@Composable
private fun ScreenState(loading: Boolean, error: String?, content: @Composable () -> Unit) {
    when {
        loading -> Box(Modifier.fillMaxSize(), Alignment.Center) { CircularProgressIndicator() }
        error != null -> Box(Modifier.fillMaxSize().padding(24.dp), Alignment.Center) {
            Text(error, color = CcColor.ErrorRed)
        }
        else -> content()
    }
}

@Composable
private fun SectionTitle(text: String) {
    Text(text, fontSize = 18.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(vertical = 8.dp))
}

// ---------- Dashboard ----------

@Composable
fun DoctorDashboardScreen(vm: DashboardViewModel, onOpenQueue: () -> Unit) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.load() }
    ScreenState(ui.loading, ui.error) {
        val d = ui.data ?: return@ScreenState
        LazyColumn(Modifier.fillMaxSize().padding(16.dp)) {
            item {
                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp)) {
                    d.kpis.take(3).forEach { k ->
                        CcStatTile(label = k.label, value = k.value, tint = CcColor.Blue, modifier = Modifier.weight(1f))
                    }
                }
            }
            item { SectionTitle("Now serving") }
            item {
                CcCard(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                    val c = d.current
                    if (c == null) Text("No patient in the room.") else Row(verticalAlignment = Alignment.CenterVertically) {
                        CcAvatar(c.name)
                        Spacer(Modifier.width(12.dp))
                        Column { Text(c.name, fontWeight = FontWeight.SemiBold); c.token?.let { Text("Token $it", color = CcColor.TextSecondary) } }
                    }
                }
            }
            item {
                Row(Modifier.fillMaxWidth().padding(vertical = 8.dp)) {
                    Button(onClick = onOpenQueue) { Text("Open queue") }
                }
            }
            item { SectionTitle("Queue preview") }
            items(d.queuePreview) { e ->
                CcCard(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CcAvatar(e.name, size = 32.dp)
                        Spacer(Modifier.width(12.dp))
                        Text(e.name, Modifier.weight(1f))
                        e.token?.let { CcStatusPill(text = it, color = CcColor.Blue) }
                    }
                }
            }
        }
    }
}

// ---------- Queue ----------

@Composable
fun DoctorQueueScreen(vm: QueueViewModel, onOpenPatient: (String) -> Unit) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.start() }
    ScreenState(ui.loading && ui.state == null, ui.error) {
        val s = ui.state
        Column(Modifier.fillMaxSize().padding(16.dp)) {
            CcCard(Modifier.fillMaxWidth()) {
                val c = s?.current
                if (c == null) Text("No patient in the room.") else Row(verticalAlignment = Alignment.CenterVertically) {
                    CcAvatar(c.name)
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) { Text(c.name, fontWeight = FontWeight.SemiBold); c.token?.let { Text("Token $it", color = CcColor.TextSecondary) } }
                    c.status?.let { CcStatusPill(text = it, color = CcColor.Mint) }
                }
            }
            Row(Modifier.fillMaxWidth().padding(top = 12.dp), Arrangement.spacedBy(8.dp)) {
                Button(onClick = { vm.callNext() }, enabled = !ui.loading, modifier = Modifier.weight(1f)) { Text("Call next") }
                OutlinedButton(onClick = { vm.complete() }, enabled = !ui.loading, modifier = Modifier.weight(1f)) { Text("Complete") }
                OutlinedButton(onClick = { vm.skip() }, enabled = !ui.loading, modifier = Modifier.weight(1f)) { Text("Skip") }
            }
            SectionTitle("Waiting (${s?.waiting?.size ?: 0})")
            LazyColumn(Modifier.fillMaxSize()) {
                items(s?.waiting ?: emptyList()) { e ->
                    CcCard(Modifier.fillMaxWidth().padding(vertical = 4.dp).clickable { e.patientId?.let(onOpenPatient) }) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            CcAvatar(e.name, size = 32.dp)
                            Spacer(Modifier.width(12.dp))
                            Text(e.name, Modifier.weight(1f))
                            e.token?.let { CcStatusPill(text = it, color = CcColor.Blue) }
                        }
                    }
                }
            }
        }
    }
}

// ---------- Patients ----------

@Composable
fun DoctorPatientsScreen(vm: PatientsViewModel, onOpenPatient: (String) -> Unit, onPatientRegistered: (String) -> Unit) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.loadFirst() }

    if (ui.showRegisterDialog) {
        RegisterPatientDialog(
            registering = ui.registering,
            error = ui.registerError,
            onDismiss = { vm.closeRegisterDialog() },
            onSave = { name, age, sex, blood, phone -> vm.registerPatient(name, age, sex, blood, phone, onPatientRegistered) },
        )
    }

    Column(Modifier.fillMaxSize().padding(16.dp)) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(
                value = ui.query,
                onValueChange = { vm.search(it) },
                label = { Text("Search patients") },
                modifier = Modifier.weight(1f),
            )
            Button(onClick = { vm.openRegisterDialog() }) { Text("+ New") }
        }
        Text(
            "No assistant to register patients for you? Tap \"+ New\" to register one yourself, then prescribe right away.",
            color = CcColor.TextSecondary,
            fontSize = 12.sp,
            modifier = Modifier.padding(top = 6.dp),
        )
        ui.error?.let { Text(it, color = CcColor.ErrorRed, modifier = Modifier.padding(top = 8.dp)) }
        LazyColumn(Modifier.fillMaxSize().padding(top = 8.dp)) {
            itemsIndexed(ui.patients) { index, p ->
                if (index == ui.patients.lastIndex) LaunchedEffect(index) { vm.loadNextPage() }
                CcCard(Modifier.fillMaxWidth().padding(vertical = 4.dp).clickable { onOpenPatient(p.id) }) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CcAvatar(p.name)
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(p.name, fontWeight = FontWeight.SemiBold)
                            Text(listOfNotNull(p.age?.let { "${it}y" }, p.sex, p.blood).joinToString(" · "), color = CcColor.TextSecondary, fontSize = 13.sp)
                        }
                        p.phone?.let { Text(it, color = CcColor.TextSecondary, fontSize = 13.sp) }
                    }
                }
            }
            if (ui.loading) item { Box(Modifier.fillMaxWidth().padding(16.dp), Alignment.Center) { CircularProgressIndicator() } }
        }
    }
}

// ---------- Patient detail ----------

@Composable
fun DoctorPatientDetailScreen(vm: PatientDetailViewModel, patientId: String, onPrescribe: (String) -> Unit) {
    val ui by vm.state.collectAsState()
    var showVitals by remember { mutableStateOf(false) }
    LaunchedEffect(patientId) { vm.load(patientId) }

    if (showVitals) RecordVitalsDialog(recording = ui.recording, onDismiss = { showVitals = false }, onSave = { body ->
        vm.recordVitals(patientId, body) { showVitals = false }
    })

    ScreenState(ui.loading, ui.error) {
        val p = ui.patient ?: return@ScreenState
        LazyColumn(Modifier.fillMaxSize().padding(16.dp)) {
            item {
                CcCard(Modifier.fillMaxWidth()) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CcAvatar(p.name, size = 56.dp)
                        Spacer(Modifier.width(16.dp))
                        Column {
                            Text(p.name, fontWeight = FontWeight.Bold, fontSize = 18.sp)
                            Text(listOfNotNull(p.age?.let { "${it}y" }, p.sex, p.blood, p.phone).joinToString(" · "), color = CcColor.TextSecondary)
                            if (p.allergies.isNotEmpty()) Row(Modifier.padding(top = 6.dp)) {
                                p.allergies.take(3).forEach { CcStatusPill(text = it, color = CcColor.Pink, modifier = Modifier.padding(end = 6.dp)) }
                            }
                        }
                    }
                }
            }
            item {
                Row(Modifier.fillMaxWidth().padding(top = 12.dp), Arrangement.spacedBy(8.dp)) {
                    Button(onClick = { onPrescribe(patientId) }, modifier = Modifier.weight(1f)) { Text("Prescribe") }
                    OutlinedButton(onClick = { showVitals = true }, modifier = Modifier.weight(1f)) { Text("Record vitals") }
                }
            }
            item { SectionTitle("Latest vitals") }
            item {
                val v = ui.vitals?.current
                CcCard(Modifier.fillMaxWidth()) {
                    if (v == null) Text("No vitals recorded.") else Text(
                        listOfNotNull(
                            v.bp?.let { "BP $it" }, v.pulse?.let { "Pulse $it" }, v.weight?.let { "Wt $it" },
                            v.glucose?.let { "Glu $it" }, v.temp?.let { "Temp $it" },
                        ).joinToString("   "),
                    )
                }
            }
            item { SectionTitle("History") }
            items(ui.history) { e ->
                CcCard(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                    Column {
                        Text(e.title ?: e.kind ?: "Event", fontWeight = FontWeight.Medium)
                        e.detail?.let { Text(it, color = CcColor.TextSecondary, fontSize = 13.sp) }
                        e.at?.let { Text(it, color = CcColor.TextSecondary, fontSize = 12.sp) }
                    }
                }
            }
        }
    }
}

@Composable
private fun RecordVitalsDialog(recording: Boolean, onDismiss: () -> Unit, onSave: (RecordVitalsBody) -> Unit) {
    var bp by remember { mutableStateOf("") }
    var pulse by remember { mutableStateOf("") }
    var weight by remember { mutableStateOf("") }
    var glucose by remember { mutableStateOf("") }
    var temp by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Record vitals") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                OutlinedTextField(bp, { bp = it }, label = { Text("Blood pressure") }, modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp))
                OutlinedTextField(pulse, { pulse = it }, label = { Text("Pulse") }, modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp))
                OutlinedTextField(weight, { weight = it }, label = { Text("Weight") }, modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp))
                OutlinedTextField(glucose, { glucose = it }, label = { Text("Glucose") }, modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp))
                OutlinedTextField(temp, { temp = it }, label = { Text("Temperature") }, modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp))
            }
        },
        confirmButton = {
            Button(
                enabled = !recording,
                onClick = { onSave(RecordVitalsBody(bp = bp.ifBlank { null }, pulse = pulse.ifBlank { null }, weight = weight.ifBlank { null }, glucose = glucose.ifBlank { null }, temp = temp.ifBlank { null })) },
            ) { Text("Save") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

@Composable
private fun RegisterPatientDialog(
    registering: Boolean,
    error: String?,
    onDismiss: () -> Unit,
    onSave: (name: String, age: String, sex: String, blood: String, phone: String) -> Unit,
) {
    var name by remember { mutableStateOf("") }
    var age by remember { mutableStateOf("") }
    var sex by remember { mutableStateOf("") }
    var blood by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Register new patient") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                OutlinedTextField(name, { name = it }, label = { Text("Full name") }, modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp), singleLine = true)
                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(age, { age = it }, label = { Text("Age") }, modifier = Modifier.weight(1f).padding(vertical = 4.dp), singleLine = true)
                    OutlinedTextField(sex, { sex = it }, label = { Text("Sex (M/F)") }, modifier = Modifier.weight(1f).padding(vertical = 4.dp), singleLine = true)
                }
                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(blood, { blood = it }, label = { Text("Blood") }, modifier = Modifier.weight(1f).padding(vertical = 4.dp), singleLine = true)
                    OutlinedTextField(phone, { phone = it }, label = { Text("Phone") }, modifier = Modifier.weight(1f).padding(vertical = 4.dp), singleLine = true)
                }
                error?.let { Text(it, color = CcColor.ErrorRed, fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp)) }
            }
        },
        confirmButton = {
            Button(enabled = !registering, onClick = { onSave(name, age, sex, blood, phone) }) {
                Text(if (registering) "Registering…" else "Register & prescribe")
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

// ---------- Prescribe ----------

@Composable
fun DoctorPrescribeScreen(vm: PrescribeViewModel, patientId: String, onDone: () -> Unit) {
    val ui by vm.state.collectAsState()
    if (ui.issuedShareUrl != null) {
        Column(Modifier.fillMaxSize().padding(24.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
            Text("Prescription issued", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
            ui.issuedShareUrl?.takeIf { it != "issued" }?.let { Text(it, color = CcColor.TextSecondary, modifier = Modifier.padding(top = 8.dp)) }
            Button(onClick = onDone, modifier = Modifier.padding(top = 20.dp)) { Text("Done") }
        }
        return
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp)) {
        Text("New prescription", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
        OutlinedTextField(ui.dx, { vm.setDx(it) }, label = { Text("Diagnosis") }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
        OutlinedTextField(ui.drugQuery, { vm.searchDrugs(it) }, label = { Text("Search medicine") }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
        ui.results.take(6).forEach { drug ->
            CcCard(Modifier.fillMaxWidth().padding(vertical = 3.dp).clickable { vm.addLine(drug) }) {
                Column {
                    Text(drug.name, fontWeight = FontWeight.Medium)
                    Text(listOfNotNull(drug.generic, drug.strength, drug.form).joinToString(" · "), color = CcColor.TextSecondary, fontSize = 13.sp)
                }
            }
        }
        SectionTitle("Selected medicines (${ui.lines.size})")
        ui.lines.forEachIndexed { i, line ->
            CcCard(Modifier.fillMaxWidth().padding(vertical = 3.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(line.name, fontWeight = FontWeight.Medium)
                        Text(listOfNotNull(line.dose, line.duration).joinToString(" · "), color = CcColor.TextSecondary, fontSize = 13.sp)
                    }
                    TextButton(onClick = { vm.removeLine(i) }) { Text("Remove") }
                }
            }
        }
        ui.error?.let { Text(it, color = CcColor.ErrorRed, modifier = Modifier.padding(top = 8.dp)) }
        Button(
            onClick = { vm.issue(patientId) },
            enabled = !ui.issuing && ui.lines.isNotEmpty(),
            modifier = Modifier.fillMaxWidth().padding(top = 16.dp),
        ) { Text(if (ui.issuing) "Issuing…" else "Issue prescription") }
        Spacer(Modifier.height(24.dp))
    }
}

// ---------- Appointments ----------

@Composable
fun DoctorAppointmentsScreen(vm: AppointmentsViewModel) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.load() }
    ScreenState(ui.loading && ui.appointments.isEmpty() && ui.requests.isEmpty(), ui.error) {
        LazyColumn(Modifier.fillMaxSize().padding(16.dp), contentPadding = PaddingValues(bottom = 24.dp)) {
            item { SectionTitle("Today") }
            if (ui.appointments.isEmpty()) item { Text("No appointments today.", color = CcColor.TextSecondary) }
            items(ui.appointments) { a ->
                CcCard(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CcAvatar(a.name, size = 32.dp)
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) { Text(a.name, fontWeight = FontWeight.Medium); a.time?.let { Text(it, color = CcColor.TextSecondary, fontSize = 13.sp) } }
                        a.status?.let { CcStatusPill(text = it, color = CcColor.Mint) }
                    }
                }
            }
            item { SectionTitle("Requests") }
            if (ui.requests.isEmpty()) item { Text("No pending requests.", color = CcColor.TextSecondary) }
            items(ui.requests) { r ->
                CcCard(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CcAvatar(r.name, size = 32.dp)
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(r.name, fontWeight = FontWeight.Medium)
                            (r.reason ?: r.slot)?.let { Text(it, color = CcColor.TextSecondary, fontSize = 13.sp) }
                        }
                        Button(onClick = { vm.approve(r.id) }) { Text("Approve") }
                    }
                }
            }
        }
    }
}
