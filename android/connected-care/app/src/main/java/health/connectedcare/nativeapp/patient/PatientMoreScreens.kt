package health.connectedcare.nativeapp.patient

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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import health.connectedcare.nativeapp.designsystem.CcAvatar
import health.connectedcare.nativeapp.designsystem.CcCard
import health.connectedcare.nativeapp.designsystem.CcColor
import health.connectedcare.nativeapp.designsystem.CcStatusPill

@Composable
private fun PState(loading: Boolean, error: String?, content: @Composable () -> Unit) {
    when {
        loading -> Box(Modifier.fillMaxSize(), Alignment.Center) { CircularProgressIndicator() }
        error != null -> Box(Modifier.fillMaxSize().padding(24.dp), Alignment.Center) { Text(error, color = CcColor.ErrorRed) }
        else -> content()
    }
}

@Composable
private fun PTitle(text: String) {
    Text(text, fontSize = 18.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(vertical = 8.dp))
}

// ---------- History ----------
@Composable
fun PatientHistoryScreen(vm: PatientHistoryViewModel) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.load() }
    PState(ui.loading, ui.error) {
        if (ui.items.isEmpty()) {
            Box(Modifier.fillMaxSize().padding(24.dp), Alignment.Center) { Text("No history yet.", color = CcColor.TextSecondary) }
            return@PState
        }
        LazyColumn(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(ui.items) { e ->
                CcCard(Modifier.fillMaxWidth()) {
                    Column {
                        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
                            Text(e.title ?: e.kind ?: "Event", fontWeight = FontWeight.SemiBold)
                            e.kind?.let { CcStatusPill(text = it, color = CcColor.Blue) }
                        }
                        e.detail?.let { Text(it, color = CcColor.TextSecondary, fontSize = 13.sp) }
                        val meta = listOfNotNull(e.doctorName, e.whenText).joinToString(" · ")
                        if (meta.isNotBlank()) Text(meta, color = CcColor.TextSecondary, fontSize = 12.sp)
                    }
                }
            }
        }
    }
}

// ---------- Health tools ----------
@Composable
fun PatientHealthScreen(vm: PatientHealthViewModel) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.load() }
    PState(ui.loading, ui.error) {
        LazyColumn(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            item { PTitle("Reminders") }
            if (ui.reminders.isEmpty()) item { Text("No reminders.", color = CcColor.TextSecondary) }
            items(ui.reminders) { r ->
                CcCard(Modifier.fillMaxWidth()) {
                    Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(r.medicineName, fontWeight = FontWeight.SemiBold)
                            val sub = listOfNotNull(r.dosage, r.times.joinToString(", ").ifBlank { null }).joinToString(" · ")
                            if (sub.isNotBlank()) Text(sub, color = CcColor.TextSecondary, fontSize = 12.sp)
                        }
                        OutlinedButton(onClick = { vm.markReminderTaken(r.id) }) { Text("Taken") }
                    }
                }
            }
            item { PTitle("Recent vitals") }
            if (ui.vitals.isEmpty()) item { Text("No vitals recorded.", color = CcColor.TextSecondary) }
            items(ui.vitals.take(10)) { v ->
                CcCard(Modifier.fillMaxWidth()) {
                    Column {
                        val line = listOfNotNull(
                            v.bp?.let { "BP $it" }, v.pulse?.let { "Pulse $it" },
                            v.weight?.let { "Wt $it" }, v.glucose?.let { "Glu $it" }, v.temp?.let { "Temp $it" },
                        ).joinToString(" · ")
                        Text(line.ifBlank { "—" }, fontWeight = FontWeight.Medium, fontSize = 13.sp)
                        v.whenText?.let { Text(it, color = CcColor.TextSecondary, fontSize = 11.sp) }
                    }
                }
            }
            if (ui.refills.isNotEmpty()) {
                item { PTitle("Refills") }
                items(ui.refills) { rf ->
                    CcCard(Modifier.fillMaxWidth()) {
                        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
                            Text(rf.medicineName ?: rf.prescriptionId ?: "Refill", fontWeight = FontWeight.Medium)
                            rf.status?.let { CcStatusPill(text = it, color = CcColor.Orange) }
                        }
                    }
                }
            }
        }
    }
}

// ---------- Family ----------
@Composable
fun PatientFamilyScreen(vm: PatientFamilyViewModel) {
    val ui by vm.state.collectAsState()
    var name by remember { mutableStateOf("") }
    var relation by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    LaunchedEffect(Unit) { vm.load() }
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        CcCard(Modifier.fillMaxWidth()) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Add family member", fontWeight = FontWeight.SemiBold)
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Name") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = relation, onValueChange = { relation = it }, label = { Text("Relation") }, modifier = Modifier.weight(1f), singleLine = true)
                    OutlinedTextField(value = phone, onValueChange = { phone = it }, label = { Text("Phone") }, modifier = Modifier.weight(1f), singleLine = true)
                }
                Button(onClick = { vm.add(name, relation, phone); name = ""; relation = ""; phone = "" }, modifier = Modifier.fillMaxWidth()) { Text("Add") }
            }
        }
        Spacer(Modifier.height(12.dp))
        PState(ui.loading, ui.error) {
            if (ui.items.isEmpty()) Text("No family members added.", color = CcColor.TextSecondary)
            else LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(ui.items) { m ->
                    CcCard(Modifier.fillMaxWidth()) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            CcAvatar(m.name)
                            Spacer(Modifier.width(12.dp))
                            Column {
                                Text(m.name, fontWeight = FontWeight.SemiBold)
                                val sub = listOfNotNull(m.relation, m.phone).joinToString(" · ")
                                if (sub.isNotBlank()) Text(sub, color = CcColor.TextSecondary, fontSize = 12.sp)
                            }
                        }
                    }
                }
            }
        }
    }
}

// ---------- Need blood ----------
@Composable
fun PatientNeedBloodScreen(vm: NeedBloodViewModel) {
    val ui by vm.state.collectAsState()
    var group by remember { mutableStateOf("") }
    var district by remember { mutableStateOf("") }
    LaunchedEffect(Unit) { vm.loadStats() }
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        CcCard(Modifier.fillMaxWidth()) {
            Row(Modifier.fillMaxWidth(), Arrangement.SpaceAround) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) { Text("${ui.total}", fontWeight = FontWeight.Bold, fontSize = 20.sp, color = MaterialTheme.colorScheme.primary); Text("Donors", color = CcColor.TextSecondary, fontSize = 12.sp) }
                Column(horizontalAlignment = Alignment.CenterHorizontally) { Text("${ui.available}", fontWeight = FontWeight.Bold, fontSize = 20.sp, color = MaterialTheme.colorScheme.primary); Text("Available", color = CcColor.TextSecondary, fontSize = 12.sp) }
                ui.hotline?.let { Column(horizontalAlignment = Alignment.CenterHorizontally) { Text(it, fontWeight = FontWeight.Bold, fontSize = 14.sp, color = CcColor.ErrorRed); Text("Hotline", color = CcColor.TextSecondary, fontSize = 12.sp) } }
            }
        }
        Spacer(Modifier.height(12.dp))
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            OutlinedTextField(value = group, onValueChange = { group = it }, label = { Text("Blood group") }, modifier = Modifier.weight(1f), singleLine = true)
            OutlinedTextField(value = district, onValueChange = { district = it }, label = { Text("District") }, modifier = Modifier.weight(1f), singleLine = true)
        }
        Button(onClick = { vm.search(group, district) }, modifier = Modifier.fillMaxWidth().padding(top = 8.dp)) { Text("Search donors") }
        Spacer(Modifier.height(12.dp))
        PState(ui.loading, ui.error) {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(ui.donors) { d ->
                    CcCard(Modifier.fillMaxWidth()) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            CcAvatar(d.name)
                            Spacer(Modifier.width(12.dp))
                            Column(Modifier.weight(1f)) {
                                Text(d.name, fontWeight = FontWeight.SemiBold)
                                val sub = listOfNotNull(d.district, d.area, d.phone).joinToString(" · ")
                                if (sub.isNotBlank()) Text(sub, color = CcColor.TextSecondary, fontSize = 12.sp)
                            }
                            d.bloodGroup?.let { CcStatusPill(text = it, color = CcColor.ErrorRed) }
                        }
                    }
                }
            }
        }
    }
}

// ---------- Patient AI ----------
@Composable
fun PatientAiScreen(vm: PatientAiViewModel) {
    val ui by vm.state.collectAsState()
    var input by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        LazyColumn(Modifier.weight(1f).fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (ui.messages.isEmpty()) item { Text("Ask a health question. Answers are assistive — always confirm with your doctor.", color = CcColor.TextSecondary) }
            items(ui.messages) { m ->
                val mine = m.role == "user"
                Row(Modifier.fillMaxWidth(), horizontalArrangement = if (mine) Arrangement.End else Arrangement.Start) {
                    Surface(color = if (mine) CcColor.Primary else CcColor.Surface, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth(0.85f)) {
                        Text(m.content, modifier = Modifier.padding(12.dp), color = if (mine) Color.White else CcColor.TextPrimary)
                    }
                }
            }
            if (ui.sending) item { Text("…", color = CcColor.TextSecondary) }
        }
        ui.error?.let { Text(it, color = CcColor.ErrorRed, fontSize = 12.sp) }
        Row(Modifier.fillMaxWidth().padding(top = 8.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            OutlinedTextField(value = input, onValueChange = { input = it }, modifier = Modifier.weight(1f), placeholder = { Text("Message") }, singleLine = true)
            IconButton(onClick = { vm.send(input); input = "" }) { Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Send", tint = MaterialTheme.colorScheme.primary) }
        }
    }
}
