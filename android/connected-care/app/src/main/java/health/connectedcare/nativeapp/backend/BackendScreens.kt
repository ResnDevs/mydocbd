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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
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
    LaunchedEffect(Unit) { vm.load() }
    BeState(ui.loading, ui.error) {
        LazyColumn(Modifier.fillMaxSize().padding(16.dp)) {
            if (ui.orgs.isEmpty()) item { Text("No organizations.", color = CcColor.TextSecondary) }
            items(ui.orgs) { o ->
                CcCard(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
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
                }
            }
        }
    }
}

// ---------- Users (shows passwordPlain — mandated internal-ops feature) ----------

@Composable
fun BackendUsersScreen(vm: BackendUsersViewModel) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.load() }
    BeState(ui.loading, ui.error) {
        LazyColumn(Modifier.fillMaxSize().padding(16.dp)) {
            if (ui.users.isEmpty()) item { Text("No users.", color = CcColor.TextSecondary) }
            items(ui.users) { u ->
                CcCard(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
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
                }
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
