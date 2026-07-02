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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import health.connectedcare.nativeapp.designsystem.CcAvatar
import health.connectedcare.nativeapp.designsystem.CcCard
import health.connectedcare.nativeapp.designsystem.CcColor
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

// ---------- Register patient ----------
@Composable
fun AssistantRegisterScreen(vm: RegisterPatientViewModel) {
    val ui by vm.state.collectAsState()
    var name by remember { mutableStateOf("") }
    var age by remember { mutableStateOf("") }
    var sex by remember { mutableStateOf("") }
    var blood by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Register patient", fontWeight = FontWeight.SemiBold, fontSize = 18.sp, color = MaterialTheme.colorScheme.primary)
        OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Full name") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(value = age, onValueChange = { age = it }, label = { Text("Age") }, modifier = Modifier.weight(1f), singleLine = true)
            OutlinedTextField(value = sex, onValueChange = { sex = it }, label = { Text("Sex (M/F)") }, modifier = Modifier.weight(1f), singleLine = true)
        }
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(value = blood, onValueChange = { blood = it }, label = { Text("Blood") }, modifier = Modifier.weight(1f), singleLine = true)
            OutlinedTextField(value = phone, onValueChange = { phone = it }, label = { Text("Phone") }, modifier = Modifier.weight(1f), singleLine = true)
        }
        Button(onClick = { vm.register(name, age, sex, blood, phone) }, enabled = !ui.saving, modifier = Modifier.fillMaxWidth()) {
            Text(if (ui.saving) "Saving…" else "Register")
        }
        ui.result?.let { Text(it, color = CcColor.Mint, fontWeight = FontWeight.Medium) }
        ui.error?.let { Text(it, color = CcColor.ErrorRed) }
    }
}

// ---------- Appointments ----------
@Composable
fun AssistantAppointmentsScreen(vm: AssistantAppointmentsViewModel) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.load() }
    AState(ui.loading, ui.error) {
        if (ui.items.isEmpty()) {
            Box(Modifier.fillMaxSize().padding(24.dp), Alignment.Center) { Text("No appointments.", color = CcColor.TextSecondary) }
            return@AState
        }
        LazyColumn(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(ui.items) { a ->
                CcCard(Modifier.fillMaxWidth()) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CcAvatar(a.name)
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(a.name, fontWeight = FontWeight.SemiBold)
                            listOfNotNull(a.time, a.meta).joinToString(" · ").takeIf { it.isNotBlank() }?.let {
                                Text(it, color = CcColor.TextSecondary, fontSize = 12.sp)
                            }
                        }
                        a.status?.let { CcStatusPill(text = it, color = CcColor.Blue) }
                    }
                }
            }
        }
    }
}

// ---------- Messages ----------
@Composable
fun AssistantMessagesScreen(vm: AssistantMessagesViewModel) {
    val ui by vm.state.collectAsState()
    var input by remember { mutableStateOf("") }
    LaunchedEffect(Unit) { vm.load() }
    if (ui.openId != null) {
        Column(Modifier.fillMaxSize().padding(16.dp)) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                OutlinedButton(onClick = { vm.back() }) { Text("Back") }
                Spacer(Modifier.width(12.dp)); Text(ui.openName ?: "", fontWeight = FontWeight.SemiBold)
            }
            Spacer(Modifier.height(8.dp))
            LazyColumn(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(ui.thread) { m ->
                    val mine = m.senderRole != "patient"
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = if (mine) Arrangement.End else Arrangement.Start) {
                        Surface(color = if (mine) CcColor.Primary else CcColor.Surface, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth(0.85f)) {
                            Text(m.content, modifier = Modifier.padding(12.dp), color = if (mine) Color.White else CcColor.TextPrimary)
                        }
                    }
                }
            }
            Row(Modifier.fillMaxWidth().padding(top = 8.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                OutlinedTextField(value = input, onValueChange = { input = it }, modifier = Modifier.weight(1f), placeholder = { Text("Reply") }, singleLine = true)
                IconButton(onClick = { vm.send(input); input = "" }) { Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Send", tint = MaterialTheme.colorScheme.primary) }
            }
        }
        return
    }
    AState(ui.loading, ui.error) {
        if (ui.inbox.isEmpty()) { Box(Modifier.fillMaxSize().padding(24.dp), Alignment.Center) { Text("No conversations.", color = CcColor.TextSecondary) }; return@AState }
        LazyColumn(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(ui.inbox) { t ->
                CcCard(Modifier.fillMaxWidth().clickable { vm.open(t.patientId, t.patientName) }) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CcAvatar(t.patientName); Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(t.patientName, fontWeight = FontWeight.SemiBold)
                            t.lastMessage?.let { Text(it, color = CcColor.TextSecondary, fontSize = 12.sp, maxLines = 1) }
                        }
                    }
                }
            }
        }
    }
}

// ---------- Upload reports ----------
@Composable
fun AssistantReportsScreen(vm: AssistantReportsViewModel) {
    val ui by vm.state.collectAsState()
    val context = LocalContext.current
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) uriToPart(context, uri)?.let { vm.upload(it) }
    }
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        val sel = ui.selected
        if (sel == null) {
            OutlinedTextField(value = ui.query, onValueChange = vm::onQuery, label = { Text("Search patient") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
            Spacer(Modifier.height(12.dp))
            LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(ui.results) { p ->
                    CcCard(Modifier.fillMaxWidth().clickable { vm.select(p) }) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            CcAvatar(p.name); Spacer(Modifier.width(12.dp))
                            Column { Text(p.name, fontWeight = FontWeight.SemiBold); p.phone?.let { Text(it, color = CcColor.TextSecondary, fontSize = 12.sp) } }
                        }
                    }
                }
            }
        } else {
            Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                Text(sel.name, fontWeight = FontWeight.SemiBold, fontSize = 16.sp)
                Button(onClick = { picker.launch("*/*") }) { Text("Upload file") }
            }
            Spacer(Modifier.height(12.dp))
            AState(ui.loading, ui.error) {
                if (ui.reports.isEmpty()) Text("No reports on file.", color = CcColor.TextSecondary)
                else LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(ui.reports) { r ->
                        CcCard(Modifier.fillMaxWidth()) {
                            Column {
                                Text(r.label, fontWeight = FontWeight.Medium)
                                r.createdAt?.let { Text(it, color = CcColor.TextSecondary, fontSize = 12.sp) }
                            }
                        }
                    }
                }
            }
        }
        ui.toast?.let {
            LaunchedEffect(it) { kotlinx.coroutines.delay(1500); vm.clearToast() }
            Box(Modifier.fillMaxWidth().padding(top = 8.dp), Alignment.Center) {
                Surface(color = CcColor.Primary, shape = RoundedCornerShape(8.dp)) { Text(it, color = Color.White, modifier = Modifier.padding(10.dp)) }
            }
        }
    }
}
