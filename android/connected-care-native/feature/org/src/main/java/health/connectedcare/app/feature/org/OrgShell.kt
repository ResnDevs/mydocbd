package health.connectedcare.app.feature.org

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.MedicalServices
import androidx.compose.material.icons.filled.Payments
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.windowsizeclass.WindowWidthSizeClass
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.font.FontWeight
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import health.connectedcare.app.designsystem.component.CcButton
import health.connectedcare.app.designsystem.component.CcButtonVariant
import health.connectedcare.app.designsystem.component.CcCard
import health.connectedcare.app.designsystem.theme.CcSpacing
import health.connectedcare.app.designsystem.theme.LocalCcColors
import health.connectedcare.app.model.OrgDoctor
import health.connectedcare.app.model.OrgInfo
import health.connectedcare.app.ui.AsyncContent
import health.connectedcare.app.ui.shell.NavItem
import health.connectedcare.app.ui.shell.PortalScaffold

private val tabs = listOf(
    NavItem("overview", "Overview", Icons.Filled.Dashboard),
    NavItem("doctors", "Doctors", Icons.Filled.MedicalServices),
    NavItem("billing", "Billing", Icons.Filled.Payments),
)

@Composable
fun OrgShell(onLogout: () -> Unit) {
    val vm: OrgViewModel = hiltViewModel()
    var route by rememberSaveable { mutableStateOf("overview") }
    val widthDp = LocalConfiguration.current.screenWidthDp
    val sizeClass = if (widthDp < 600) WindowWidthSizeClass.Compact else WindowWidthSizeClass.Medium

    PortalScaffold(tabs, route, { route = it }, sizeClass) { inner ->
        when (route) {
            "overview" -> OrgOverviewScreen(vm, onLogout, inner)
            "doctors" -> OrgDoctorsScreen(vm, inner)
            "billing" -> OrgBillingScreen(vm, inner)
        }
    }
}

@Composable
private fun OrgOverviewScreen(vm: OrgViewModel, onLogout: () -> Unit, modifier: Modifier) {
    val overview by vm.overview.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.md)) {
        AsyncContent(overview, onRetry = vm::refreshAll) { o ->
            Text(o.org?.name ?: "Organization", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
            Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                Tile("Doctors", o.totalDoctors.toString(), Modifier.weight(1f))
                Tile("Patients", o.totalPatients.toString(), Modifier.weight(1f))
            }
            o.seatsLeft?.let { Tile("Seats left", "$it / ${o.seatLimit ?: "—"}", Modifier.fillMaxWidth()) }
        }
        Spacer(Modifier.weight(1f))
        CcButton("Sign out", onLogout, Modifier.fillMaxWidth(), variant = CcButtonVariant.GHOST)
    }
}

@Composable
private fun Tile(label: String, value: String, modifier: Modifier = Modifier) {
    val cc = LocalCcColors.current
    CcCard(modifier) {
        Text(value, style = MaterialTheme.typography.displaySmall, color = cc.primary)
        Text(label, style = MaterialTheme.typography.bodySmall, color = cc.muted)
    }
}

@Composable
private fun OrgDoctorsScreen(vm: OrgViewModel, modifier: Modifier) {
    val doctors by vm.doctors.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Doctors", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(doctors, onRetry = vm::refreshAll) { list ->
            if (list.isEmpty()) Text("No doctors.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            else LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                items(list, key = { it.id }) { DoctorRow(it) }
            }
        }
    }
}

@Composable
private fun DoctorRow(d: OrgDoctor) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Text(d.name ?: "Doctor", style = MaterialTheme.typography.titleMedium, color = cc.heading, fontWeight = FontWeight.SemiBold)
        Text(
            listOfNotNull(d.spec, d.chambers.firstOrNull()?.name, if (d.external) "external" else null).joinToString(" · "),
            style = MaterialTheme.typography.bodySmall, color = cc.muted,
        )
    }
}

@Composable
private fun OrgBillingScreen(vm: OrgViewModel, modifier: Modifier) {
    val billing by vm.billing.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.md)) {
        Text("Billing", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(billing, onRetry = vm::refreshAll) { b ->
            CcCard(Modifier.fillMaxWidth()) {
                Column(verticalArrangement = Arrangement.spacedBy(CcSpacing.xs)) {
                    Line("Active doctors", b.activeDoctors?.toString() ?: "—")
                    Line("Price per seat", b.pricePerSeatBdt?.let { "৳ $it" } ?: "—")
                    Line("Monthly total", b.monthlyTotalBdt?.let { "৳ $it" } ?: "—")
                    Line("Seat limit", b.seatLimit?.toString() ?: "—")
                    Line("Seats left", b.seatsLeft?.toString() ?: "—")
                }
            }
        }
    }
}

@Composable
private fun Line(label: String, value: String) {
    val cc = LocalCcColors.current
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(label, style = MaterialTheme.typography.bodyMedium, color = cc.muted)
        Text(value, style = MaterialTheme.typography.bodyMedium, color = cc.text, fontWeight = FontWeight.SemiBold)
    }
}
