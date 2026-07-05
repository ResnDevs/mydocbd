package health.connectedcare.nativeapp.assistant

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import health.connectedcare.nativeapp.data.doctor.QueueEntry
import health.connectedcare.nativeapp.designsystem.CcAvatar
import health.connectedcare.nativeapp.designsystem.CcCard
import health.connectedcare.nativeapp.designsystem.CcColor
import health.connectedcare.nativeapp.designsystem.CcStatTile
import health.connectedcare.nativeapp.designsystem.CcStatusPill
import health.connectedcare.nativeapp.ui.uriToPart

@Composable
private fun AState(loading: Boolean, error: String?, content: @Composable () -> Unit) {
    when {
        loading -> Box(Modifier.fillMaxSize(), Alignment.Center) { CircularProgressIndicator() }
        error != null -> Box(Modifier.fillMaxSize().padding(24.dp), Alignment.Center) { Text(error, color = CcColor.ErrorRed) }
        else -> content()
    }
}

@Composable
private fun ATitle(text: String) {
    Text(text, fontSize = 18.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(vertical = 8.dp))
}

// ---------- Dashboard ----------

@Composable
fun AssistantDashboardScreen(vm: AssistantDashboardViewModel, quickAddVm: AssistantPatientsViewModel) {
    val ui by vm.state.collectAsState()
    var showQuickAdd by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { vm.load() }

    if (showQuickAdd) {
        QuickAddPatientDialog(
            vm = quickAddVm,
            onDismiss = {
                showQuickAdd = false
                quickAddVm.resetQuickAdd()
            },
        )
    }

    Box(Modifier.fillMaxSize()) {
        AState(ui.loading, ui.error) {
            val d = ui.data ?: return@AState
            LazyColumn(Modifier.fillMaxSize().padding(16.dp)) {
                item {
                    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp)) {
                        d.kpis.take(3).forEach { k -> CcStatTile(label = k.label, value = k.value, tint = CcColor.Blue, modifier = Modifier.weight(1f)) }
                    }
                }
                item { ATitle("Today's schedule") }
                if (d.schedule.isEmpty()) item { Text("Nothing scheduled.", color = CcColor.TextSecondary) }
                items(d.schedule) { s ->
                    CcCard(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(s.name, fontWeight = FontWeight.Medium)
                                Text(listOfNotNull(s.time, s.meta).joinToString(" · "), color = CcColor.TextSecondary, fontSize = 13.sp)
                            }
                            s.status?.let { CcStatusPill(text = it, color = CcColor.Mint) }
                        }
                    }
                }
                item { Spacer(Modifier.height(72.dp)) } // keep last row clear of the FAB
            }
        }
        FloatingActionButton(
            onClick = { showQuickAdd = true },
            modifier = Modifier.align(Alignment.BottomEnd).padding(24.dp),
        ) { Icon(Icons.Filled.Add, contentDescription = "Register or queue a patient") }
    }
}

/**
 * Dashboard "+" flow: register (and auto-queue, if a chamber is set) a
 * patient, then — without leaving the dialog — optionally upload a report
 * for that same patient right away.
 */
@Composable
private fun QuickAddPatientDialog(vm: AssistantPatientsViewModel, onDismiss: () -> Unit) {
    val ui by vm.state.collectAsState()
    val context = LocalContext.current
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) uriToPart(context, uri)?.let { vm.uploadReportForCreated(it) }
    }

    if (ui.createdPatientId == null) {
        RegisterPatientDialog(
            registering = ui.registering,
            onDismiss = onDismiss,
            onRegister = { n, a, s, b, p -> vm.register(n, a, s, b, p) {} },
        )
    } else {
        AlertDialog(
            onDismissRequest = onDismiss,
            title = { Text("Patient added") },
            text = {
                Column {
                    ui.message?.let { Text(it, color = MaterialTheme.colorScheme.primary) }
                    Text(
                        "Upload a report for ${ui.createdPatientName} now, or skip and do it later from Upload Reports.",
                        color = CcColor.TextSecondary,
                        fontSize = 13.sp,
                        modifier = Modifier.padding(top = 8.dp),
                    )
                    ui.reportMessage?.let { Text(it, color = CcColor.Mint, modifier = Modifier.padding(top = 8.dp)) }
                }
            },
            confirmButton = {
                Button(enabled = !ui.uploadingReport, onClick = { picker.launch("*/*") }) {
                    Text(if (ui.uploadingReport) "Uploading…" else "Upload report")
                }
            },
            dismissButton = { TextButton(onClick = onDismiss) { Text("Done") } },
        )
    }
}

// ---------- Queue ----------

@Composable
fun AssistantQueueScreen(vm: AssistantQueueViewModel) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.start() }
    var editEntry by remember { mutableStateOf<QueueEntry?>(null) }

    editEntry?.let { entry ->
        var dx by remember { mutableStateOf(entry.initialDiagnosis ?: "") }
        AlertDialog(
            onDismissRequest = { editEntry = null },
            title = { Text("Initial diagnosis") },
            text = { OutlinedTextField(dx, { dx = it }, label = { Text("Diagnosis / reason") }, modifier = Modifier.fillMaxWidth()) },
            confirmButton = { Button(onClick = { vm.setDiagnosis(entry.id, dx); editEntry = null }) { Text("Save") } },
            dismissButton = { TextButton(onClick = { editEntry = null }) { Text("Cancel") } },
        )
    }

    AState(ui.loading && ui.state == null, ui.error) {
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
            ATitle("Waiting (${s?.waiting?.size ?: 0})")
            LazyColumn(Modifier.fillMaxSize()) {
                items(s?.waiting ?: emptyList()) { e ->
                    CcCard(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            CcAvatar(e.name, size = 32.dp)
                            Spacer(Modifier.width(12.dp))
                            Column(Modifier.weight(1f)) {
                                Text(e.name, fontWeight = FontWeight.Medium)
                                e.initialDiagnosis?.takeIf { it.isNotBlank() }?.let { Text(it, color = CcColor.TextSecondary, fontSize = 13.sp) }
                            }
                            OutlinedButton(onClick = { editEntry = e }) { Text("Dx") }
                        }
                    }
                }
            }
        }
    }
}

// ---------- Patients / register ----------

@Composable
fun AssistantPatientsScreen(vm: AssistantPatientsViewModel) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.start() }
    var showRegister by remember { mutableStateOf(false) }

    if (showRegister) RegisterPatientDialog(registering = ui.registering, onDismiss = { showRegister = false }, onRegister = { n, a, s, b, p ->
        vm.register(n, a, s, b, p) { showRegister = false }
    })

    Column(Modifier.fillMaxSize().padding(16.dp)) {
        OutlinedTextField(ui.query, { vm.search(it) }, label = { Text("Search patients") }, modifier = Modifier.fillMaxWidth())
        Button(onClick = { showRegister = true }, modifier = Modifier.fillMaxWidth().padding(top = 8.dp)) { Text("Register walk-in patient") }
        ui.message?.let { Text(it, color = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(top = 8.dp)) }
        ui.error?.let { Text(it, color = CcColor.ErrorRed, modifier = Modifier.padding(top = 8.dp)) }
        LazyColumn(Modifier.fillMaxSize().padding(top = 8.dp)) {
            if (ui.loading) item { Box(Modifier.fillMaxWidth().padding(16.dp), Alignment.Center) { CircularProgressIndicator() } }
            items(ui.results) { p ->
                CcCard(Modifier.fillMaxWidth().padding(vertical = 4.dp).clickable { vm.checkIn(p.id, p.name) }) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CcAvatar(p.name)
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(p.name, fontWeight = FontWeight.Medium)
                            Text(listOfNotNull(p.age?.let { "${it}y" }, p.sex, p.blood, p.phone).joinToString(" · "), color = CcColor.TextSecondary, fontSize = 13.sp)
                        }
                        CcStatusPill(text = "Check in", color = CcColor.Mint)
                    }
                }
            }
        }
    }
}

@Composable
private fun RegisterPatientDialog(registering: Boolean, onDismiss: () -> Unit, onRegister: (String, Int, String, String, String) -> Unit) {
    var name by remember { mutableStateOf("") }
    var age by remember { mutableStateOf("") }
    var sex by remember { mutableStateOf("M") }
    var blood by remember { mutableStateOf("O+") }
    var phone by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Register patient") },
        text = {
            Column {
                OutlinedTextField(name, { name = it }, label = { Text("Full name") }, modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp))
                OutlinedTextField(phone, { phone = it }, label = { Text("Phone (01XXXXXXXXX)") }, modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp))
                OutlinedTextField(age, { age = it }, label = { Text("Age") }, modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp))
                OutlinedTextField(sex, { sex = it }, label = { Text("Sex (M/F)") }, modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp))
                OutlinedTextField(blood, { blood = it }, label = { Text("Blood group") }, modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp))
            }
        },
        confirmButton = {
            Button(enabled = !registering && name.isNotBlank() && phone.isNotBlank(), onClick = { onRegister(name, age.toIntOrNull() ?: 0, sex, blood, phone) }) {
                Text(if (registering) "Saving…" else "Register")
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}
