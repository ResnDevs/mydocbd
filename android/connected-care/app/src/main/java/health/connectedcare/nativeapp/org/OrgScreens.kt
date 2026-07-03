package health.connectedcare.nativeapp.org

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
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import health.connectedcare.nativeapp.data.org.OrgOverview
import health.connectedcare.nativeapp.designsystem.CcAvatar
import health.connectedcare.nativeapp.designsystem.CcCard
import health.connectedcare.nativeapp.designsystem.CcColor
import health.connectedcare.nativeapp.designsystem.CcStatTile
import health.connectedcare.nativeapp.designsystem.CcStatusPill

@Composable
private fun OState(loading: Boolean, error: String?, content: @Composable () -> Unit) {
    when {
        loading -> Box(Modifier.fillMaxSize(), Alignment.Center) { CircularProgressIndicator() }
        error != null -> Box(Modifier.fillMaxSize().padding(24.dp), Alignment.Center) { Text(error, color = CcColor.ErrorRed) }
        else -> content()
    }
}

@Composable
private fun OTitle(text: String) {
    Text(text, fontSize = 18.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(vertical = 8.dp))
}

@Composable
private fun SubscriptionCard(o: OrgOverview) {
    CcCard(Modifier.fillMaxWidth()) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("Subscription", fontWeight = FontWeight.SemiBold)
                Text(listOfNotNull(o.subscription.status, o.subscription.renewsAt?.let { "renews $it" }).joinToString(" · "), color = CcColor.TextSecondary, fontSize = 13.sp)
            }
            CcStatusPill(text = if (o.subscription.active) "Active" else "Inactive", color = if (o.subscription.active) CcColor.Mint else CcColor.Pink)
        }
    }
}

// ---------- Dashboard ----------

@Composable
fun OrgDashboardScreen(vm: OrgDashboardViewModel) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.load() }
    OState(ui.loading, ui.error) {
        val o = ui.data ?: return@OState
        LazyColumn(Modifier.fillMaxSize().padding(16.dp)) {
            item { Text(o.org.name, fontSize = 22.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(bottom = 8.dp)) }
            item {
                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp)) {
                    CcStatTile(label = "Active doctors", value = o.activeDoctors.toString(), tint = CcColor.Blue, modifier = Modifier.weight(1f))
                    CcStatTile(label = "Patients", value = o.totalPatients.toString(), tint = CcColor.Mint, modifier = Modifier.weight(1f))
                }
            }
            item {
                Row(Modifier.fillMaxWidth().padding(top = 12.dp), Arrangement.spacedBy(12.dp)) {
                    CcStatTile(label = "Monthly (৳)", value = o.monthlyTotalBdt.toString(), tint = CcColor.Orange, modifier = Modifier.weight(1f))
                    CcStatTile(label = "Seats left", value = o.seatsLeft.toString(), tint = CcColor.Yellow, modifier = Modifier.weight(1f))
                }
            }
            item { Spacer(Modifier.width(12.dp)); OTitle("Billing") }
            item { SubscriptionCard(o) }
        }
    }
}

// ---------- Doctors ----------

@Composable
fun OrgDoctorsScreen(vm: OrgDoctorsViewModel) {
    val ui by vm.state.collectAsState()
    var showAdd by remember { mutableStateOf(false) }
    var n by remember { mutableStateOf("") }; var ph by remember { mutableStateOf("") }; var pw by remember { mutableStateOf("") }
    var spec by remember { mutableStateOf("") }; var bmdc by remember { mutableStateOf("") }
    var cn by remember { mutableStateOf("") }; var cc by remember { mutableStateOf("") }; var ca by remember { mutableStateOf("") }; var cs by remember { mutableStateOf("") }
    LaunchedEffect(Unit) { vm.load() }
    androidx.compose.foundation.layout.Column(Modifier.fillMaxWidth()) {
        OutlinedButton(onClick = { showAdd = !showAdd }, modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp)) {
            Text(if (showAdd) "Hide add form" else "Add doctor")
        }
        if (showAdd) {
            CcCard(Modifier.fillMaxWidth().padding(horizontal = 16.dp)) {
                androidx.compose.foundation.layout.Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Doctor", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                    OutlinedTextField(value = n, onValueChange = { n = it }, label = { Text("Name") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(value = ph, onValueChange = { ph = it }, label = { Text("Phone") }, modifier = Modifier.weight(1f), singleLine = true)
                        OutlinedTextField(value = pw, onValueChange = { pw = it }, label = { Text("Password") }, modifier = Modifier.weight(1f), singleLine = true)
                    }
                    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(value = spec, onValueChange = { spec = it }, label = { Text("Specialty") }, modifier = Modifier.weight(1f), singleLine = true)
                        OutlinedTextField(value = bmdc, onValueChange = { bmdc = it }, label = { Text("BMDC") }, modifier = Modifier.weight(1f), singleLine = true)
                    }
                    Text("Chamber", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(value = cn, onValueChange = { cn = it }, label = { Text("Name") }, modifier = Modifier.weight(1f), singleLine = true)
                        OutlinedTextField(value = cc, onValueChange = { cc = it }, label = { Text("City") }, modifier = Modifier.weight(1f), singleLine = true)
                    }
                    OutlinedTextField(value = ca, onValueChange = { ca = it }, label = { Text("Address") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    OutlinedTextField(value = cs, onValueChange = { cs = it }, label = { Text("Schedule") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    Button(onClick = {
                        vm.addDoctor(n, ph, pw, spec, bmdc, cn, cc, ca, cs)
                        n = ""; ph = ""; pw = ""; spec = ""; bmdc = ""; cn = ""; cc = ""; ca = ""; cs = ""; showAdd = false
                    }, modifier = Modifier.fillMaxWidth()) { Text("Create doctor") }
                }
            }
        }
    }
    OState(ui.loading, ui.error) {
        LazyColumn(Modifier.fillMaxSize().padding(16.dp)) {
            if (ui.doctors.isEmpty()) item { Text("No doctors yet.", color = CcColor.TextSecondary) }
            items(ui.doctors) { d ->
                CcCard(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CcAvatar(d.name)
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(d.name, fontWeight = FontWeight.SemiBold)
                            Text(listOfNotNull(d.spec, d.phone).joinToString(" · "), color = CcColor.TextSecondary, fontSize = 13.sp)
                            d.chambers.firstOrNull()?.let { Text(it.name, color = CcColor.TextSecondary, fontSize = 12.sp) }
                        }
                        Column(horizontalAlignment = Alignment.End) {
                            CcStatusPill(text = if (d.active) "Active" else "Suspended", color = if (d.active) CcColor.Mint else CcColor.Pink)
                            OutlinedButton(onClick = { vm.toggleActive(d.id, !d.active) }, modifier = Modifier.padding(top = 6.dp)) {
                                Text(if (d.active) "Suspend" else "Activate")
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
            androidx.compose.material3.Surface(color = CcColor.Primary, shape = androidx.compose.foundation.shape.RoundedCornerShape(8.dp)) {
                Text(it, color = androidx.compose.ui.graphics.Color.White, modifier = Modifier.padding(12.dp))
            }
        }
    }
}

// ---------- Billing ----------

@Composable
fun OrgBillingScreen(vm: OrgBillingViewModel) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.load() }
    OState(ui.loading, ui.error) {
        val o = ui.data ?: return@OState
        LazyColumn(Modifier.fillMaxSize().padding(16.dp)) {
            item {
                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp)) {
                    CcStatTile(label = "Active seats", value = o.activeDoctors.toString(), tint = CcColor.Blue, modifier = Modifier.weight(1f))
                    CcStatTile(label = "Price/seat (৳)", value = o.pricePerSeatBdt.toString(), tint = CcColor.Mint, modifier = Modifier.weight(1f))
                }
            }
            item {
                Row(Modifier.fillMaxWidth().padding(top = 12.dp), Arrangement.spacedBy(12.dp)) {
                    CcStatTile(label = "Monthly (৳)", value = o.monthlyTotalBdt.toString(), tint = CcColor.Orange, modifier = Modifier.weight(1f))
                    CcStatTile(label = "Seats left", value = o.seatsLeft.toString(), tint = CcColor.Yellow, modifier = Modifier.weight(1f))
                }
            }
            item { Spacer(Modifier.width(12.dp)); OTitle("Subscription") }
            item { SubscriptionCard(o) }
        }
    }
}
