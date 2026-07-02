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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Surface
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
    MState(ui.loading, ui.error, ui.items.isEmpty(), "No doctors.") {
        LazyColumn(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(ui.items) { d ->
                CcCard(Modifier.fillMaxWidth()) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CcAvatar(d.displayName); Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(d.displayName, fontWeight = FontWeight.SemiBold)
                            listOfNotNull(d.spec, d.bmdc).joinToString(" · ").takeIf { it.isNotBlank() }?.let { Text(it, color = CcColor.TextSecondary, fontSize = 12.sp) }
                        }
                        CcStatusPill(text = if (d.isActive) "active" else "suspended", color = if (d.isActive) CcColor.Mint else CcColor.ErrorRed)
                    }
                }
            }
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
    MState(ui.loading, ui.error, ui.flags.isEmpty(), "No feature flags set.") {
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
