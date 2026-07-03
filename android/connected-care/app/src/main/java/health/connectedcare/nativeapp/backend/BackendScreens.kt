package health.connectedcare.nativeapp.backend

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.height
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
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import health.connectedcare.nativeapp.data.backend.PlatformUser
import health.connectedcare.nativeapp.designsystem.CcAvatar
import health.connectedcare.nativeapp.designsystem.CcCard
import health.connectedcare.nativeapp.designsystem.CcColor
import health.connectedcare.nativeapp.designsystem.CcStatTile
import health.connectedcare.nativeapp.designsystem.CcStatusPill

@Composable
private fun BeState(loading: Boolean, error: String?, content: @Composable () -> Unit) {
    when {
        loading -> Box(Modifier.fillMaxSize(), Alignment.Center) { CircularProgressIndicator() }
        error != null -> Box(Modifier.fillMaxSize().padding(24.dp), Alignment.Center) { Text(error, color = CcColor.ErrorRed) }
        else -> content()
    }
}

// ---------- Overview ----------

@Composable
fun BackendOverviewScreen(vm: BackendOverviewViewModel) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.load() }
    BeState(ui.loading, ui.error) {
        val d = ui.data ?: return@BeState
        Column(Modifier.fillMaxSize().padding(16.dp)) {
            Text("Platform overview", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(bottom = 12.dp))
            Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp)) {
                CcStatTile(label = "Organizations", value = d.organizations.toString(), tint = CcColor.Blue, modifier = Modifier.weight(1f))
                CcStatTile(label = "Users", value = d.users.toString(), tint = CcColor.Mint, modifier = Modifier.weight(1f))
            }
            Row(Modifier.fillMaxWidth().padding(top = 12.dp), Arrangement.spacedBy(12.dp)) {
                CcStatTile(label = "Payments", value = d.successfulPayments.toString(), tint = CcColor.Orange, modifier = Modifier.weight(1f))
                CcStatTile(label = "Logins", value = d.logins.toString(), tint = CcColor.Yellow, modifier = Modifier.weight(1f))
            }
        }
    }
}

// ---------- Organizations ----------

@Composable
fun BackendOrgsScreen(vm: BackendOrgsViewModel) {
    val ui by vm.state.collectAsState()
    var showCreate by remember { mutableStateOf(false) }
    var cName by remember { mutableStateOf("") }
    var cPhone by remember { mutableStateOf("") }
    var cPassword by remember { mutableStateOf("") }
    var cEmail by remember { mutableStateOf("") }
    var confirmDeleteOrg by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(Unit) { vm.load() }

    confirmDeleteOrg?.let { id ->
        AlertDialog(
            onDismissRequest = { confirmDeleteOrg = null },
            title = { Text("Delete organization?") },
            text = { Text("This permanently removes the organization and its data.") },
            confirmButton = { TextButton(onClick = { vm.delete(id); confirmDeleteOrg = null }) { Text("Delete", color = CcColor.ErrorRed) } },
            dismissButton = { TextButton(onClick = { confirmDeleteOrg = null }) { Text("Cancel") } },
        )
    }

    Column(Modifier.fillMaxSize()) {
        OutlinedButton(onClick = { showCreate = !showCreate }, modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)) {
            Text(if (showCreate) "Hide create form" else "Create organization")
        }
        if (showCreate) {
            CcCard(Modifier.fillMaxWidth().padding(horizontal = 16.dp)) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = cName, onValueChange = { cName = it }, label = { Text("Organization name") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    OutlinedTextField(value = cPhone, onValueChange = { cPhone = it }, label = { Text("Owner phone") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    OutlinedTextField(value = cPassword, onValueChange = { cPassword = it }, label = { Text("Owner password") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    OutlinedTextField(value = cEmail, onValueChange = { cEmail = it }, label = { Text("Email (optional)") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    Button(onClick = {
                        vm.create(cName, cPhone, cPassword, cEmail)
                        cName = ""; cPhone = ""; cPassword = ""; cEmail = ""; showCreate = false
                    }, modifier = Modifier.fillMaxWidth()) { Text("Create") }
                }
            }
        }
        BeState(ui.loading, ui.error) {
            LazyColumn(Modifier.fillMaxSize().padding(16.dp)) {
                if (ui.orgs.isEmpty()) item { Text("No organizations.", color = CcColor.TextSecondary) }
                items(ui.orgs) { o ->
                    CcCard(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                        Column {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                CcAvatar(o.name)
                                Spacer(Modifier.width(12.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(o.name, fontWeight = FontWeight.SemiBold)
                                    o.slug?.let { Text(it, color = CcColor.TextSecondary, fontSize = 12.sp) }
                                    Text("${o.counts.users} users · ${o.counts.patients} patients · ${o.counts.chambers} chambers", color = CcColor.TextSecondary, fontSize = 13.sp)
                                }
                                o.subscription?.status?.let { CcStatusPill(text = it, color = if (it.lowercase() == "active" || it.lowercase() == "trialing") CcColor.Mint else CcColor.Pink) }
                            }
                            Row(Modifier.fillMaxWidth().padding(top = 6.dp), Arrangement.spacedBy(8.dp)) {
                                OutlinedButton(onClick = { vm.setSubscriptionStatus(o.id, "active") }, contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 10.dp, vertical = 2.dp)) { Text("Activate", fontSize = 12.sp) }
                                OutlinedButton(onClick = { vm.setSubscriptionStatus(o.id, "suspended") }, contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 10.dp, vertical = 2.dp)) { Text("Suspend", fontSize = 12.sp) }
                                OutlinedButton(onClick = { confirmDeleteOrg = o.id }, contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 10.dp, vertical = 2.dp)) { Text("Delete", fontSize = 12.sp, color = CcColor.ErrorRed) }
                            }
                        }
                    }
                }
            }
        }
    }
    ui.toast?.let {
        LaunchedEffect(it) { kotlinx.coroutines.delay(2400); vm.clearToast() }
        Box(Modifier.fillMaxSize().padding(24.dp), Alignment.BottomCenter) {
            Surface(color = CcColor.Primary, shape = RoundedCornerShape(8.dp)) {
                Text(it, color = androidx.compose.ui.graphics.Color.White, modifier = Modifier.padding(12.dp))
            }
        }
    }
}

// ---------- Users (shows passwordPlain — mandated internal-ops feature) ----------

@Composable
fun BackendUsersScreen(vm: BackendUsersViewModel) {
    val ui by vm.state.collectAsState()
    var confirmDelete by remember { mutableStateOf<PlatformUser?>(null) }
    var showAddStaff by remember { mutableStateOf(false) }
    var sName by remember { mutableStateOf("") }
    var sPhone by remember { mutableStateOf("") }
    var sPassword by remember { mutableStateOf("") }
    var sRole by remember { mutableStateOf("admin") }
    LaunchedEffect(Unit) { vm.load() }

    confirmDelete?.let { u ->
        AlertDialog(
            onDismissRequest = { confirmDelete = null },
            title = { Text("Delete user?") },
            text = { Text("Permanently delete ${u.name}? This cannot be undone.") },
            confirmButton = { TextButton(onClick = { vm.delete(u.id); confirmDelete = null }) { Text("Delete", color = CcColor.ErrorRed) } },
            dismissButton = { TextButton(onClick = { confirmDelete = null }) { Text("Cancel") } },
        )
    }

    Column(Modifier.fillMaxWidth()) {
        OutlinedButton(onClick = { showAddStaff = !showAddStaff }, modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp)) {
            Text(if (showAddStaff) "Hide staff form" else "Add platform staff")
        }
        if (showAddStaff) {
            CcCard(Modifier.fillMaxWidth().padding(horizontal = 16.dp)) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = sName, onValueChange = { sName = it }, label = { Text("Name") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    OutlinedTextField(value = sPhone, onValueChange = { sPhone = it }, label = { Text("Phone") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    OutlinedTextField(value = sPassword, onValueChange = { sPassword = it }, label = { Text("Password (6+)") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = { sRole = "admin" }, contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 10.dp, vertical = 2.dp)) {
                            Text(if (sRole == "admin") "● admin" else "admin", fontSize = 12.sp)
                        }
                        OutlinedButton(onClick = { sRole = "backend_admin" }, contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 10.dp, vertical = 2.dp)) {
                            Text(if (sRole == "backend_admin") "● backend_admin" else "backend_admin", fontSize = 12.sp)
                        }
                    }
                    Button(onClick = {
                        vm.addStaff(sName, sPhone, sPassword, sRole)
                        sName = ""; sPhone = ""; sPassword = ""; showAddStaff = false
                    }, modifier = Modifier.fillMaxWidth()) { Text("Create staff") }
                }
            }
        }
    }

    BeState(ui.loading, ui.error) {
        LazyColumn(Modifier.fillMaxSize().padding(16.dp)) {
            if (ui.users.isEmpty()) item { Text("No users.", color = CcColor.TextSecondary) }
            items(ui.users) { u ->
                CcCard(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                    Column {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            CcAvatar(u.name)
                            Spacer(Modifier.width(12.dp))
                            Column(Modifier.weight(1f)) {
                                Text(u.name, fontWeight = FontWeight.SemiBold)
                                Text(listOfNotNull(u.role, u.organizationName, u.phone).joinToString(" · "), color = CcColor.TextSecondary, fontSize = 13.sp)
                                u.passwordPlain?.let { Text("pw: $it", color = CcColor.TextSecondary, fontSize = 12.sp, fontFamily = FontFamily.Monospace) }
                            }
                            CcStatusPill(text = if (u.active) "Active" else "Inactive", color = if (u.active) CcColor.Mint else CcColor.Pink)
                        }
                        Row(Modifier.fillMaxWidth().padding(top = 8.dp), Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(onClick = { vm.setActive(u.id, !u.active) }, contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 10.dp, vertical = 2.dp)) {
                                Text(if (u.active) "Suspend" else "Activate", fontSize = 12.sp)
                            }
                            OutlinedButton(onClick = { vm.resetPassword(u.id) }, contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 10.dp, vertical = 2.dp)) {
                                Text("Reset pw", fontSize = 12.sp)
                            }
                            OutlinedButton(onClick = { confirmDelete = u }, contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 10.dp, vertical = 2.dp)) {
                                Text("Delete", fontSize = 12.sp, color = CcColor.ErrorRed)
                            }
                        }
                    }
                }
            }
        }
    }
    ui.toast?.let {
        LaunchedEffect(it) { kotlinx.coroutines.delay(2600); vm.clearToast() }
        Box(Modifier.fillMaxSize().padding(24.dp), Alignment.BottomCenter) {
            Surface(color = CcColor.Primary, shape = RoundedCornerShape(8.dp)) {
                Text(it, color = androidx.compose.ui.graphics.Color.White, modifier = Modifier.padding(12.dp))
            }
        }
    }
}

// ---------- Payments ----------

@Composable
fun BackendPaymentsScreen(vm: BackendPaymentsViewModel) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.load() }
    BeState(ui.loading, ui.error) {
        LazyColumn(Modifier.fillMaxSize().padding(16.dp)) {
            if (ui.payments.isEmpty()) item { Text("No payments.", color = CcColor.TextSecondary) }
            items(ui.payments) { p ->
                CcCard(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(p.organizationName ?: "Payment", fontWeight = FontWeight.Medium)
                            Text(listOfNotNull(p.amountBdt?.let { "৳$it" }, p.gateway, p.tranId).joinToString(" · "), color = CcColor.TextSecondary, fontSize = 13.sp)
                            (p.paidAt ?: p.createdAt)?.let { Text(it, color = CcColor.TextSecondary, fontSize = 12.sp) }
                            OutlinedButton(onClick = { vm.refund(p.id) }, contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 10.dp, vertical = 2.dp), modifier = Modifier.padding(top = 4.dp)) {
                                Text("Refund", fontSize = 12.sp, color = CcColor.ErrorRed)
                            }
                        }
                        p.status?.let { CcStatusPill(text = it, color = if (it.lowercase() == "success") CcColor.Mint else CcColor.Orange) }
                    }
                }
            }
        }
    }
}

// ---------- Login logs ----------

@Composable
fun BackendLoginLogsScreen(vm: BackendLoginLogsViewModel) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.load() }
    BeState(ui.loading, ui.error) {
        LazyColumn(Modifier.fillMaxSize().padding(16.dp)) {
            if (ui.logs.isEmpty()) item { Text("No login attempts.", color = CcColor.TextSecondary) }
            items(ui.logs) { l ->
                CcCard(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(l.phone ?: "-", fontWeight = FontWeight.Medium)
                            Text(listOfNotNull(l.role, l.ip, l.createdAt).joinToString(" · "), color = CcColor.TextSecondary, fontSize = 12.sp)
                        }
                        CcStatusPill(text = if (l.success) "Success" else "Failed", color = if (l.success) CcColor.Mint else CcColor.Pink)
                    }
                }
            }
        }
    }
}

// ---------- Audit ----------

@Composable
fun BackendAuditScreen(vm: BackendAuditViewModel) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.load() }
    BeState(ui.loading, ui.error) {
        LazyColumn(Modifier.fillMaxSize().padding(16.dp)) {
            if (ui.events.isEmpty()) item { Text("No audit events.", color = CcColor.TextSecondary) }
            items(ui.events) { e ->
                CcCard(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                    Column {
                        Text(e.action, fontWeight = FontWeight.SemiBold)
                        e.detail?.let { Text(it, color = CcColor.TextSecondary, fontSize = 13.sp) }
                        Text(listOfNotNull(e.actorName, e.actorRole, e.at).joinToString(" · "), color = CcColor.TextSecondary, fontSize = 12.sp)
                    }
                }
            }
        }
    }
}
