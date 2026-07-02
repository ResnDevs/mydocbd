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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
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
fun BackendDoctorsScreen(vm: BackendDoctorsViewModel) {
    val ui by vm.state.collectAsState(); LaunchedEffect(Unit) { vm.load() }
    BState(ui.loading, ui.error, ui.items.isEmpty(), "No doctors.") {
        LazyColumn(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(ui.items) { d ->
                CcCard(Modifier.fillMaxWidth()) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CcAvatar(d.name); Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(d.name, fontWeight = FontWeight.SemiBold)
                            listOfNotNull(d.spec, d.orgName).joinToString(" · ").takeIf { it.isNotBlank() }?.let { Text(it, color = CcColor.TextSecondary, fontSize = 12.sp) }
                        }
                        CcStatusPill(text = if (d.active) (d.status ?: "active") else "suspended", color = if (d.active) CcColor.Mint else CcColor.ErrorRed)
                    }
                }
            }
        }
    }
}

@Composable
fun BackendPlansScreen(vm: BackendPlansViewModel) {
    val ui by vm.state.collectAsState(); LaunchedEffect(Unit) { vm.load() }
    BState(ui.loading, ui.error, ui.items.isEmpty(), "No plans.") {
        LazyColumn(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(ui.items) { p ->
                CcCard(Modifier.fillMaxWidth()) {
                    Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
                        Column {
                            Text(p.name, fontWeight = FontWeight.SemiBold)
                            p.doctorCount?.let { Text("$it doctors", color = CcColor.TextSecondary, fontSize = 12.sp) }
                        }
                        p.priceBdt?.let { Text("৳$it", color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.SemiBold) }
                    }
                }
            }
        }
    }
}

@Composable
fun BackendBackupsScreen(vm: BackendBackupsViewModel) {
    val ui by vm.state.collectAsState(); LaunchedEffect(Unit) { vm.load() }
    BState(ui.loading, ui.error, ui.items.isEmpty(), "No backups.") {
        LazyColumn(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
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

@Composable
fun BackendIntegrationsScreen(vm: BackendIntegrationsViewModel) {
    val ui by vm.state.collectAsState(); LaunchedEffect(Unit) { vm.load() }
    BState(ui.loading, ui.error, false, "") {
        val rows = ui.data?.asList() ?: emptyList()
        LazyColumn(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(rows) { (label, configured) ->
                CcCard(Modifier.fillMaxWidth()) {
                    Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
                        Text(label, fontWeight = FontWeight.Medium)
                        CcStatusPill(text = if (configured) "configured" else "not set", color = if (configured) CcColor.Mint else CcColor.Orange)
                    }
                }
            }
        }
    }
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
    BState(ui.loading, ui.error, ui.flags.isEmpty(), "No feature flags set.") {
        LazyColumn(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(ui.flags.entries.toList()) { (k, v) ->
                CcCard(Modifier.fillMaxWidth()) {
                    Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
                        Text(k, fontWeight = FontWeight.Medium)
                        CcStatusPill(text = if (v) "on" else "off", color = if (v) CcColor.Mint else CcColor.TextSecondary)
                    }
                }
            }
        }
    }
}
