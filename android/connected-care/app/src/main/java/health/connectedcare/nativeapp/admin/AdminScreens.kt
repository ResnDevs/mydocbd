package health.connectedcare.nativeapp.admin

import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import health.connectedcare.nativeapp.designsystem.CcAvatar
import health.connectedcare.nativeapp.designsystem.CcCard
import health.connectedcare.nativeapp.designsystem.CcColor
import health.connectedcare.nativeapp.designsystem.CcStatTile
import health.connectedcare.nativeapp.designsystem.CcStatusPill

@Composable
private fun AdState(loading: Boolean, error: String?, content: @Composable () -> Unit) {
    when {
        loading -> Box(Modifier.fillMaxSize(), Alignment.Center) { CircularProgressIndicator() }
        error != null -> Box(Modifier.fillMaxSize().padding(24.dp), Alignment.Center) { Text(error, color = CcColor.ErrorRed) }
        else -> content()
    }
}

@Composable
private fun AdTitle(text: String) {
    Text(text, fontSize = 18.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(vertical = 8.dp))
}

// ---------- Dashboard ----------

@Composable
fun AdminDashboardScreen(vm: AdminDashboardViewModel) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.load() }
    AdState(ui.loading, ui.error) {
        val d = ui.data ?: return@AdState
        LazyColumn(Modifier.fillMaxSize().padding(16.dp)) {
            d.title?.let { item { Text(it, fontSize = 22.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary) } }
            d.subtitle?.let { item { Text(it, color = CcColor.TextSecondary, modifier = Modifier.padding(bottom = 8.dp)) } }
            item {
                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp)) {
                    d.kpis.take(3).forEach { k -> CcStatTile(label = k.label, value = k.value, tint = CcColor.Blue, modifier = Modifier.weight(1f)) }
                }
            }
            item { AdTitle("Top doctors") }
            if (d.topDoctors.isEmpty()) item { Text("No doctors.", color = CcColor.TextSecondary) }
            items(d.topDoctors) { doc ->
                CcCard(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CcAvatar(doc.name, size = 36.dp)
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(doc.name, fontWeight = FontWeight.Medium)
                            Text(listOfNotNull(doc.specialty, doc.branch).joinToString(" · "), color = CcColor.TextSecondary, fontSize = 13.sp)
                        }
                        doc.patientCount?.let { CcStatusPill(text = "$it pts", color = CcColor.Mint) }
                    }
                }
            }
            item { AdTitle("Recent activity") }
            if (d.recentActivity.isEmpty()) item { Text("No recent activity.", color = CcColor.TextSecondary) }
            items(d.recentActivity) { a ->
                CcCard(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(a.action, fontWeight = FontWeight.Medium)
                            Text(a.actor, color = CcColor.TextSecondary, fontSize = 13.sp)
                        }
                        a.timeAgo?.let { Text(it, color = CcColor.TextSecondary, fontSize = 12.sp) }
                    }
                }
            }
        }
    }
}

// ---------- Patients ----------

@Composable
fun AdminPatientsScreen(vm: AdminPatientsViewModel, onOpenPatient: (String) -> Unit) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.loadFirst() }
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        OutlinedTextField(ui.query, { vm.search(it) }, label = { Text("Search patients") }, modifier = Modifier.fillMaxWidth())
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
fun AdminPatientDetailScreen(vm: AdminPatientDetailViewModel, patientId: String) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(patientId) { vm.load(patientId) }
    AdState(ui.loading, ui.error) {
        val p = ui.patient ?: return@AdState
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
            item { AdTitle("History") }
            if (ui.history.isEmpty()) item { Text("No history.", color = CcColor.TextSecondary) }
            items(ui.history) { e ->
                CcCard(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                    Column {
                        Text(e.type ?: "Event", fontWeight = FontWeight.Medium)
                        e.details?.let { Text(it, color = CcColor.TextSecondary, fontSize = 13.sp) }
                        Text(listOfNotNull(e.actor, e.date).joinToString(" · "), color = CcColor.TextSecondary, fontSize = 12.sp)
                    }
                }
            }
        }
    }
}

// ---------- Staff ----------

@Composable
fun AdminStaffScreen(vm: AdminStaffViewModel) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.load() }
    AdState(ui.loading, ui.error) {
        LazyColumn(Modifier.fillMaxSize().padding(16.dp)) {
            if (ui.staff.isEmpty()) item { Text("No staff.", color = CcColor.TextSecondary) }
            items(ui.staff) { s ->
                CcCard(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CcAvatar(s.name)
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(s.name, fontWeight = FontWeight.SemiBold)
                            Text(listOfNotNull(s.role, s.branch).joinToString(" · "), color = CcColor.TextSecondary, fontSize = 13.sp)
                        }
                        Column(horizontalAlignment = Alignment.End) {
                            CcStatusPill(text = if (s.active) "Active" else "Inactive", color = if (s.active) CcColor.Mint else CcColor.Pink)
                            OutlinedButton(onClick = { vm.toggleActive(s.id, !s.active) }, modifier = Modifier.padding(top = 6.dp)) {
                                Text(if (s.active) "Suspend" else "Activate")
                            }
                        }
                    }
                }
            }
        }
    }
}

// ---------- Audit ----------

@Composable
fun AdminAuditScreen(vm: AdminAuditViewModel) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.load() }
    AdState(ui.loading, ui.error) {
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
