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
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.ui.text.style.TextAlign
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
    LaunchedEffect(patientId) { vm.load(patientId) }

    ui.pendingAllergyMed?.let { (brand, _, _) ->
        AlertDialog(
            onDismissRequest = { vm.cancelAddDespiteAllergy() },
            title = { Text("Allergy warning") },
            text = { Text("Patient is allergic to a match for \"$brand\". Add anyway?") },
            confirmButton = { Button(onClick = { vm.confirmAddDespiteAllergy() }) { Text("Add anyway") } },
            dismissButton = { TextButton(onClick = { vm.cancelAddDespiteAllergy() }) { Text("Cancel") } },
        )
    }

    if (ui.showIssueConfirm) {
        AlertDialog(
            onDismissRequest = { vm.cancelIssue() },
            title = { Text("Issue prescription?") },
            text = { Text("This sends an SMS to the patient with the prescription link and cannot be undone.") },
            confirmButton = { Button(onClick = { vm.confirmIssue() }) { Text("Issue") } },
            dismissButton = { TextButton(onClick = { vm.cancelIssue() }) { Text("Cancel") } },
        )
    }

    if (ui.issuedShareUrl != null || ui.issuedPhone != null) {
        Column(Modifier.fillMaxSize().padding(24.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
            Text("Prescription issued", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
            val phone = ui.issuedPhone
            val note = if (ui.issuedPortalRegistered) "Available in patient portal." else "Patient will use the SMS link."
            Text(
                if (phone != null) "SMS sent to +88 $phone. $note" else note,
                color = CcColor.TextSecondary,
                modifier = Modifier.padding(top = 8.dp),
                textAlign = TextAlign.Center,
            )
            Button(onClick = onDone, modifier = Modifier.padding(top = 20.dp)) { Text("Done") }
        }
        return
    }

    if (ui.loading) {
        Box(Modifier.fillMaxSize(), Alignment.Center) { CircularProgressIndicator() }
        return
    }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp)) {
        // 1. Diagnosis
        Text("1 · Diagnosis", fontWeight = FontWeight.SemiBold, fontSize = 16.sp, color = MaterialTheme.colorScheme.primary)
        OutlinedTextField(
            ui.dx, { vm.setDx(it) },
            modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
            placeholder = { Text("Enter diagnosis…") },
            minLines = 2,
        )
        if (ui.intakeDiagnosis != null) {
            Text(
                "Pre-filled from assistant intake — edit, add, or clear before issuing.",
                color = CcColor.TextSecondary, fontSize = 12.sp, modifier = Modifier.padding(top = 4.dp),
            )
        }

        // 2. Medicines
        Text("2 · Medicines (${ui.lines.size})", fontWeight = FontWeight.SemiBold, fontSize = 16.sp, color = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(top = 20.dp))
        if (ui.interactionWarnings.isNotEmpty()) {
            CcCard(Modifier.fillMaxWidth().padding(top = 8.dp)) {
                Column {
                    Text("Interaction warnings", fontWeight = FontWeight.SemiBold, color = CcColor.ErrorRed)
                    ui.interactionWarnings.forEach { Text("• $it", fontSize = 13.sp, modifier = Modifier.padding(top = 2.dp)) }
                }
            }
        }
        OutlinedTextField(
            ui.drugQuery, { vm.searchDrugs(it) },
            modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
            label = { Text("Search drug by brand or generic") },
            singleLine = true,
        )
        if (ui.drugQuery.trim().length >= 2) {
            if (ui.results.isEmpty()) {
                CcCard(Modifier.fillMaxWidth().padding(top = 4.dp).clickable { vm.setCustomOpen(true) }) {
                    Column {
                        Text("+ Add \"${ui.drugQuery.trim()}\" as custom medicine", fontWeight = FontWeight.Medium)
                        Text("Not in database — you can still prescribe it", color = CcColor.TextSecondary, fontSize = 12.sp)
                    }
                }
            } else {
                ui.results.take(8).forEach { drug ->
                    CcCard(
                        Modifier.fillMaxWidth().padding(top = 4.dp)
                            .clickable { vm.addMedicine(drug.name, listOfNotNull(drug.generic, drug.strength).joinToString(" ").trim(), false, null) },
                    ) {
                        Column {
                            Text("${drug.name} ${drug.strength.orEmpty()}".trim(), fontWeight = FontWeight.Medium)
                            Text(
                                listOfNotNull(drug.generic, drug.manufacturer).joinToString(" · "),
                                color = CcColor.TextSecondary, fontSize = 12.sp,
                            )
                        }
                    }
                }
            }
        }
        OutlinedButton(onClick = { vm.setCustomOpen(!ui.customOpen) }, modifier = Modifier.padding(top = 8.dp)) {
            Text("+ Custom medicine (not in database)")
        }
        if (ui.customOpen) {
            var customName by remember { mutableStateOf("") }
            var customGeneric by remember { mutableStateOf("") }
            CcCard(Modifier.fillMaxWidth().padding(top = 8.dp)) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(customName, { customName = it }, label = { Text("Brand / medicine name") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    OutlinedTextField(customGeneric, { customGeneric = it }, label = { Text("Generic / notes (optional)") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    Button(onClick = {
                        val name = customName.trim().ifBlank { ui.drugQuery.trim() }
                        if (name.isNotBlank()) vm.addMedicine(name, customGeneric.trim().ifBlank { "Custom / not in formulary" }, true, null)
                    }) { Text("Add to prescription") }
                }
            }
        }
        ui.lines.forEach { line ->
            CcCard(Modifier.fillMaxWidth().padding(top = 8.dp)) {
                Column {
                    Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
                        Column {
                            Text(line.name + if (line.custom) " (custom)" else "", fontWeight = FontWeight.SemiBold)
                            Text(line.generic, color = CcColor.TextSecondary, fontSize = 12.sp)
                        }
                        TextButton(onClick = { vm.removeLine(line.id) }) { Text("Remove") }
                    }
                    Row(Modifier.fillMaxWidth().padding(top = 8.dp), Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(line.dose, { vm.updateMedField(line.id, "dose", it) }, label = { Text("Dose") }, modifier = Modifier.weight(1f), singleLine = true)
                        OutlinedTextField(line.timing, { vm.updateMedField(line.id, "timing", it) }, label = { Text("Timing") }, modifier = Modifier.weight(1f), singleLine = true)
                        OutlinedTextField(line.duration, { vm.updateMedField(line.id, "duration", it) }, label = { Text("Duration") }, modifier = Modifier.weight(1f), singleLine = true)
                    }
                }
            }
        }

        // 3. Advice
        Text("3 · Advice", fontWeight = FontWeight.SemiBold, fontSize = 16.sp, color = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(top = 20.dp))
        if (ui.advice.isNotEmpty()) {
            Row(Modifier.fillMaxWidth().padding(top = 8.dp).horizontalScroll(rememberScrollState()), Arrangement.spacedBy(6.dp)) {
                ui.advice.forEachIndexed { i, a ->
                    CcStatusPill(text = "$a  ×", color = CcColor.Blue, modifier = Modifier.clickable { vm.removeAdvice(i) })
                }
            }
        }
        Row(Modifier.fillMaxWidth().padding(top = 8.dp).horizontalScroll(rememberScrollState()), Arrangement.spacedBy(6.dp)) {
            COMMON_ADVICE.filterNot { ui.advice.contains(it) }.forEach { text ->
                OutlinedButton(onClick = { vm.addAdviceLine(text) }) { Text(text, fontSize = 11.sp) }
            }
        }
        Row(Modifier.fillMaxWidth().padding(top = 8.dp), Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(ui.adviceDraft, { vm.setAdviceDraft(it) }, label = { Text("Add advice line") }, modifier = Modifier.weight(1f), singleLine = true)
            TextButton(onClick = { vm.addAdviceLine() }) { Text("Add") }
        }

        // 4. Clinical note
        Text("4 · Clinical note", fontWeight = FontWeight.SemiBold, fontSize = 16.sp, color = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(top = 20.dp))
        OutlinedTextField(
            ui.clinicalNote, { vm.setClinicalNote(it) },
            modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
            placeholder = { Text("Assessment, plan, follow-up instructions…") },
            minLines = 2,
        )

        ui.error?.let { Text(it, color = CcColor.ErrorRed, modifier = Modifier.padding(top = 12.dp)) }

        Row(Modifier.fillMaxWidth().padding(top = 16.dp), Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { vm.saveDraftNow() }, enabled = !ui.saving, modifier = Modifier.weight(1f)) {
                Text(if (ui.saving) "Saving…" else "Save draft")
            }
            Button(onClick = { vm.requestIssue() }, enabled = !ui.issuing, modifier = Modifier.weight(1f)) {
                Text(if (ui.issuing) "Issuing…" else "Issue prescription")
            }
        }
        Text(
            ui.lastSavedAt?.let { "Saved $it" } ?: "Draft auto-saves",
            color = CcColor.TextSecondary, fontSize = 11.sp, modifier = Modifier.padding(top = 6.dp),
        )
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
