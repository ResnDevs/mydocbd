package health.connectedcare.nativeapp.admin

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
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import health.connectedcare.nativeapp.data.admin.AdminWeek
import health.connectedcare.nativeapp.designsystem.CcAvatar
import health.connectedcare.nativeapp.designsystem.CcCard
import health.connectedcare.nativeapp.designsystem.CcColor
import health.connectedcare.nativeapp.designsystem.CcStatusPill

@Composable
private fun MState(loading: Boolean, error: String?, empty: Boolean, emptyText: String, content: @Composable () -> Unit) {
    when {
        loading -> Box(Modifier.fillMaxSize(), Alignment.Center) { CircularProgressIndicator() }
        error != null -> Box(Modifier.fillMaxSize().padding(24.dp), Alignment.Center) { Text(error, color = CcColor.ErrorRed) }
        empty -> Box(Modifier.fillMaxSize().padding(24.dp), Alignment.Center) { Text(emptyText, color = CcColor.TextSecondary) }
        else -> content()
    }
}

@Composable
fun AdminDoctorsScreen(vm: AdminDoctorsViewModel) {
    val ui by vm.state.collectAsState(); LaunchedEffect(Unit) { vm.load() }
    var showAdd by remember { mutableStateOf(false) }
    var aName by remember { mutableStateOf("") }
    var aPhone by remember { mutableStateOf("") }
    var aPassword by remember { mutableStateOf("") }
    var aSpec by remember { mutableStateOf("") }
    var aBmdc by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize()) {
        OutlinedButton(onClick = { showAdd = !showAdd }, modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp)) {
            Text(if (showAdd) "Hide add form" else "Add doctor")
        }
        if (showAdd) {
            CcCard(Modifier.fillMaxWidth().padding(horizontal = 16.dp)) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = aName, onValueChange = { aName = it }, label = { Text("Name") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(value = aPhone, onValueChange = { aPhone = it }, label = { Text("Phone") }, modifier = Modifier.weight(1f), singleLine = true)
                        OutlinedTextField(value = aPassword, onValueChange = { aPassword = it }, label = { Text("Password") }, modifier = Modifier.weight(1f), singleLine = true)
                    }
                    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(value = aSpec, onValueChange = { aSpec = it }, label = { Text("Specialty") }, modifier = Modifier.weight(1f), singleLine = true)
                        OutlinedTextField(value = aBmdc, onValueChange = { aBmdc = it }, label = { Text("BMDC") }, modifier = Modifier.weight(1f), singleLine = true)
                    }
                    Button(onClick = {
                        vm.create(aName, aPhone, aPassword, aSpec, aBmdc)
                        aName = ""; aPhone = ""; aPassword = ""; aSpec = ""; aBmdc = ""; showAdd = false
                    }, modifier = Modifier.fillMaxWidth()) { Text("Add doctor") }
                }
            }
        }
        MState(ui.loading, ui.error, ui.items.isEmpty(), "No doctors.") {
            LazyColumn(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(ui.items) { d ->
                    CcCard(Modifier.fillMaxWidth()) {
                        Column {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                CcAvatar(d.displayName); Spacer(Modifier.width(12.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(d.displayName, fontWeight = FontWeight.SemiBold)
                                    listOfNotNull(d.spec, d.bmdc).joinToString(" · ").takeIf { it.isNotBlank() }?.let { Text(it, color = CcColor.TextSecondary, fontSize = 12.sp) }
                                }
                                CcStatusPill(text = if (d.isActive) "active" else "suspended", color = if (d.isActive) CcColor.Mint else CcColor.ErrorRed)
                            }
                            Row(Modifier.fillMaxWidth().padding(top = 6.dp), Arrangement.spacedBy(8.dp)) {
                                OutlinedButton(onClick = { vm.setActive(d.id, !d.isActive) }, contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp)) {
                                    Text(if (d.isActive) "Suspend" else "Activate", fontSize = 12.sp)
                                }
                                OutlinedButton(onClick = { vm.delete(d.id) }, contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp)) {
                                    Text("Delete", fontSize = 12.sp, color = CcColor.ErrorRed)
                                }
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
            Surface(color = CcColor.Primary, shape = RoundedCornerShape(8.dp)) { Text(it, color = Color.White, modifier = Modifier.padding(12.dp)) }
        }
    }
}

@Composable
fun AdminPrescriptionsScreen(vm: AdminPrescriptionsViewModel) {
    val ui by vm.state.collectAsState(); LaunchedEffect(Unit) { vm.load() }
    MState(ui.loading, ui.error, ui.items.isEmpty(), "No prescriptions.") {
        LazyColumn(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(ui.items) { rx ->
                CcCard(Modifier.fillMaxWidth()) {
                    Column {
                        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
                            Text(rx.who, fontWeight = FontWeight.SemiBold)
                            rx.status?.let { CcStatusPill(text = it, color = CcColor.Blue) }
                        }
                        listOfNotNull(rx.dx, rx.whenText).joinToString(" · ").takeIf { it.isNotBlank() }?.let { Text(it, color = CcColor.TextSecondary, fontSize = 12.sp) }
                    }
                }
            }
        }
    }
}

@Composable
fun AdminReviewsScreen(vm: AdminReviewsViewModel) {
    val ui by vm.state.collectAsState(); LaunchedEffect(Unit) { vm.load() }
    MState(ui.loading, ui.error, ui.items.isEmpty(), "No reviews.") {
        LazyColumn(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(ui.items) { r ->
                CcCard(Modifier.fillMaxWidth()) {
                    Column {
                        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
                            Text(r.doctorName, fontWeight = FontWeight.SemiBold)
                            CcStatusPill(text = "★ ${r.rating}", color = CcColor.Orange)
                        }
                        Text("by ${r.patientName}", color = CcColor.TextSecondary, fontSize = 12.sp)
                        r.comment?.let { Text(it, fontSize = 13.sp) }
                    }
                }
            }
        }
    }
}

@Composable
fun AdminAnalyticsScreen(vm: AdminAnalyticsViewModel) {
    val ui by vm.state.collectAsState(); LaunchedEffect(Unit) { vm.load() }
    MState(ui.loading, ui.error, false, "") {
        val weeks = ui.data?.weeklyVolume ?: emptyList()
        Column(Modifier.fillMaxSize().padding(16.dp)) {
            Text("Weekly volume", fontSize = 18.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(vertical = 8.dp))
            AdminBars(weeks)
        }
    }
}

@Composable
private fun AdminBars(weeks: List<AdminWeek>) {
    val max = (weeks.maxOfOrNull { it.patients } ?: 1).coerceAtLeast(1)
    CcCard(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth().height(160.dp), Arrangement.spacedBy(8.dp), Alignment.Bottom) {
            weeks.forEach { w ->
                Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Bottom) {
                    Text("${w.patients}", fontSize = 11.sp, color = CcColor.TextSecondary)
                    Box(Modifier.width(22.dp).height((110 * w.patients / max).dp.coerceAtLeast(4.dp))) {
                        Surface(color = CcColor.Blue, shape = RoundedCornerShape(4.dp), modifier = Modifier.fillMaxSize()) {}
                    }
                    Text(w.label, fontSize = 9.sp, color = CcColor.TextSecondary, modifier = Modifier.padding(top = 4.dp))
                }
            }
        }
    }
}

@Composable
fun AdminFlagsScreen(vm: AdminFlagsViewModel) {
    val ui by vm.state.collectAsState(); LaunchedEffect(Unit) { vm.load() }
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        if (ui.dirty) {
            Button(onClick = { vm.save() }, modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp)) { Text("Save changes") }
        }
        MState(ui.loading, ui.error, ui.flags.isEmpty(), "No feature flags set.") {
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
    ui.toast?.let {
        LaunchedEffect(it) { kotlinx.coroutines.delay(2400); vm.clearToast() }
        Box(Modifier.fillMaxSize().padding(24.dp), Alignment.BottomCenter) {
            Surface(color = CcColor.Primary, shape = RoundedCornerShape(8.dp)) { Text(it, color = Color.White, modifier = Modifier.padding(12.dp)) }
        }
    }
}
