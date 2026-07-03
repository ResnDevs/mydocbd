package health.connectedcare.nativeapp.backend

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import health.connectedcare.nativeapp.data.backend.PlatformPlan
import health.connectedcare.nativeapp.designsystem.CcAvatar
import health.connectedcare.nativeapp.designsystem.CcCard
import health.connectedcare.nativeapp.designsystem.CcColor
import health.connectedcare.nativeapp.designsystem.CcStatusPill

@Composable
private fun BState(loading: Boolean, error: String?, empty: Boolean, emptyText: String, content: @Composable () -> Unit) {
    when {
        loading -> Box(Modifier.fillMaxSize(), Alignment.Center) { CircularProgressIndicator() }
        error != null -> Box(Modifier.fillMaxSize().padding(24.dp), Alignment.Center) { Text(error, color = CcColor.ErrorRed) }
        empty -> Box(Modifier.fillMaxSize().padding(24.dp), Alignment.Center) { Text(emptyText, color = CcColor.TextSecondary) }
        else -> content()
    }
}

@Composable
private fun BToast(msg: String?, clear: () -> Unit) {
    msg?.let {
        LaunchedEffect(it) { kotlinx.coroutines.delay(2400); clear() }
        Box(Modifier.fillMaxSize().padding(24.dp), Alignment.BottomCenter) {
            Surface(color = CcColor.Primary, shape = RoundedCornerShape(8.dp)) {
                Text(it, color = Color.White, modifier = Modifier.padding(12.dp))
            }
        }
    }
}

private val TinyBtn = PaddingValues(horizontal = 10.dp, vertical = 2.dp)

@Composable
fun BackendDoctorsScreen(vm: BackendDoctorsViewModel) {
    val ui by vm.state.collectAsState(); LaunchedEffect(Unit) { vm.load() }
    BState(ui.loading, ui.error, ui.items.isEmpty(), "No doctors.") {
        LazyColumn(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(ui.items) { d ->
                CcCard(Modifier.fillMaxWidth()) {
                    Column {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            CcAvatar(d.name); Spacer(Modifier.width(12.dp))
                            Column(Modifier.weight(1f)) {
                                Text(d.name, fontWeight = FontWeight.SemiBold)
                                listOfNotNull(d.spec, d.orgName).joinToString(" · ").takeIf { it.isNotBlank() }?.let { Text(it, color = CcColor.TextSecondary, fontSize = 12.sp) }
                            }
                            CcStatusPill(text = if (d.active) (d.status ?: "active") else "suspended", color = if (d.active) CcColor.Mint else CcColor.ErrorRed)
                        }
                        Row(Modifier.fillMaxWidth().padding(top = 6.dp), Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(onClick = { vm.setSubscriptionStatus(d.id, "active") }, contentPadding = TinyBtn) { Text("Activate sub", fontSize = 12.sp) }
                            OutlinedButton(onClick = { vm.setSubscriptionStatus(d.id, "suspended") }, contentPadding = TinyBtn) { Text("Suspend sub", fontSize = 12.sp, color = CcColor.ErrorRed) }
                        }
                    }
                }
            }
        }
    }
    BToast(ui.toast) { vm.clearToast() }
}

@Composable
fun BackendPlansScreen(vm: BackendPlansViewModel) {
    val ui by vm.state.collectAsState(); LaunchedEffect(Unit) { vm.load() }
    var newName by remember { mutableStateOf("") }
    var newPrice by remember { mutableStateOf("") }
    var editing by remember { mutableStateOf<PlatformPlan?>(null) }
    var editName by remember { mutableStateOf("") }
    var editPrice by remember { mutableStateOf("") }

    editing?.let { p ->
        AlertDialog(
            onDismissRequest = { editing = null },
            title = { Text("Edit plan") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = editName, onValueChange = { editName = it }, label = { Text("Name") }, singleLine = true)
                    OutlinedTextField(value = editPrice, onValueChange = { editPrice = it }, label = { Text("Price (৳)") }, singleLine = true)
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    vm.update(p.id ?: "", editName.ifBlank { null }, editPrice.toIntOrNull())
                    editing = null
                }) { Text("Save") }
            },
            dismissButton = { TextButton(onClick = { editing = null }) { Text("Cancel") } },
        )
    }

    Column(Modifier.fillMaxSize().padding(16.dp)) {
        CcCard(Modifier.fillMaxWidth()) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Create plan", fontWeight = FontWeight.SemiBold)
                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = newName, onValueChange = { newName = it }, label = { Text("Name") }, modifier = Modifier.weight(1f), singleLine = true)
                    OutlinedTextField(value = newPrice, onValueChange = { newPrice = it }, label = { Text("৳/month") }, modifier = Modifier.weight(1f), singleLine = true)
                }
                Button(onClick = { vm.create(newName, newPrice); newName = ""; newPrice = "" }, modifier = Modifier.fillMaxWidth()) { Text("Create") }
            }
        }
        Spacer(Modifier.padding(6.dp))
        BState(ui.loading, ui.error, ui.items.isEmpty(), "No plans.") {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(ui.items) { p ->
                    CcCard(Modifier.fillMaxWidth()) {
                        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                            Column {
                                Text(p.name, fontWeight = FontWeight.SemiBold)
                                p.doctorCount?.let { Text("$it doctors", color = CcColor.TextSecondary, fontSize = 12.sp) }
                            }
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                p.priceBdt?.let { Text("৳$it", color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.SemiBold) }
                                OutlinedButton(onClick = { editing = p; editName = p.name; editPrice = p.priceBdt ?: "" }, contentPadding = TinyBtn) { Text("Edit", fontSize = 12.sp) }
                            }
                        }
                    }
                }
            }
        }
    }
    BToast(ui.toast) { vm.clearToast() }
}

@Composable
fun BackendBackupsScreen(vm: BackendBackupsViewModel) {
    val ui by vm.state.collectAsState(); LaunchedEffect(Unit) { vm.load() }
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        Button(onClick = { vm.run() }, modifier = Modifier.fillMaxWidth()) { Text("Run backup now") }
        Spacer(Modifier.padding(6.dp))
        BState(ui.loading, ui.error, ui.items.isEmpty(), "No backups.") {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(ui.items) { b ->
                    CcCard(Modifier.fillMaxWidth()) {
                        Column {
                            Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
                                Text(b.source ?: "Backup", fontWeight = FontWeight.SemiBold)
                                b.status?.let { CcStatusPill(text = it, color = if (it == "success") CcColor.Mint else CcColor.Orange) }
                            }
                            val meta = listOfNotNull(
                                b.patientCount?.let { "$it patients" }, b.userCount?.let { "$it users" }, b.createdAt,
                            ).joinToString(" · ")
                            if (meta.isNotBlank()) Text(meta, color = CcColor.TextSecondary, fontSize = 12.sp)
                        }
                    }
                }
            }
        }
    }
    BToast(ui.toast) { vm.clearToast() }
}

@Composable
fun BackendIntegrationsScreen(vm: BackendIntegrationsViewModel) {
    val ui by vm.state.collectAsState(); LaunchedEffect(Unit) { vm.load() }
    var aiModel by remember { mutableStateOf("") }
    BState(ui.loading, ui.error, false, "") {
        val rows = ui.data?.asList() ?: emptyList()
        LazyColumn(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(rows) { (label, configured) ->
                CcCard(Modifier.fillMaxWidth()) {
                    Column {
                        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
                            Text(label, fontWeight = FontWeight.Medium)
                            CcStatusPill(text = if (configured) "configured" else "not set", color = if (configured) CcColor.Mint else CcColor.Orange)
                        }
                        val testKind = when (label) {
                            "SMS gateway" -> "sms"; "Email gateway" -> "email"; "Push notifications" -> "push"; else -> null
                        }
                        testKind?.let {
                            OutlinedButton(onClick = { vm.test(it) }, contentPadding = TinyBtn, modifier = Modifier.padding(top = 6.dp)) {
                                Text("Send test", fontSize = 12.sp)
                            }
                        }
                        if (label == "AI assistant") {
                            Row(Modifier.fillMaxWidth().padding(top = 6.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                                OutlinedTextField(value = aiModel, onValueChange = { aiModel = it }, label = { Text("Model id") }, modifier = Modifier.weight(1f), singleLine = true)
                                OutlinedButton(onClick = { vm.saveAiModel(aiModel) }, contentPadding = TinyBtn) { Text("Save", fontSize = 12.sp) }
                            }
                        }
                    }
                }
            }
        }
    }
    BToast(ui.toast) { vm.clearToast() }
}

@Composable
fun BackendBloodScreen(vm: BackendBloodViewModel) {
    val ui by vm.state.collectAsState(); LaunchedEffect(Unit) { vm.load() }
    BState(ui.loading, ui.error, ui.items.isEmpty(), "No blood donors.") {
        LazyColumn(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(ui.items) { d ->
                CcCard(Modifier.fillMaxWidth()) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CcAvatar(d.name); Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(d.name, fontWeight = FontWeight.SemiBold)
                            listOfNotNull(d.district, d.phone).joinToString(" · ").takeIf { it.isNotBlank() }?.let { Text(it, color = CcColor.TextSecondary, fontSize = 12.sp) }
                        }
                        d.bloodGroup?.let { CcStatusPill(text = it, color = CcColor.ErrorRed) }
                    }
                }
            }
        }
    }
}

@Composable
fun BackendFlagsScreen(vm: BackendFlagsViewModel) {
    val ui by vm.state.collectAsState(); LaunchedEffect(Unit) { vm.load() }
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        if (ui.dirty) {
            Button(onClick = { vm.save() }, modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp)) { Text("Save changes") }
        }
        BState(ui.loading, ui.error, ui.flags.isEmpty(), "No feature flags set.") {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(ui.flags.entries.toList()) { (k, v) ->
                    CcCard(Modifier.fillMaxWidth()) {
                        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                            Text(k, fontWeight = FontWeight.Medium)
                            Switch(checked = v, onCheckedChange = { vm.toggle(k) })
                        }
                    }
                }
            }
        }
    }
    BToast(ui.toast) { vm.clearToast() }
}
