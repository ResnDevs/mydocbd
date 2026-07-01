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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.MedicalServices
import androidx.compose.material.icons.filled.Payments
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.windowsizeclass.WindowWidthSizeClass
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.font.FontWeight
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import health.connectedcare.app.designsystem.component.CcButton
import health.connectedcare.app.designsystem.component.CcButtonSize
import health.connectedcare.app.designsystem.component.CcButtonVariant
import health.connectedcare.app.designsystem.component.CcCard
import health.connectedcare.app.designsystem.component.CcTextField
import health.connectedcare.app.designsystem.theme.CcSpacing
import health.connectedcare.app.designsystem.theme.LocalCcColors
import health.connectedcare.app.model.CreateOrgDoctorRequest
import health.connectedcare.app.model.OrgChamberInput
import health.connectedcare.app.model.OrgDoctor
import health.connectedcare.app.model.OrgInfo
import health.connectedcare.app.ui.AsyncContent
import health.connectedcare.app.ui.shell.NavItem
import health.connectedcare.app.ui.shell.PortalScaffold
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController

private val tabs = listOf(
    NavItem("overview", "Overview", Icons.Filled.Dashboard),
    NavItem("doctors", "Doctors", Icons.Filled.MedicalServices),
    NavItem("billing", "Billing", Icons.Filled.Payments),
)

private object OrgRoutes {
    const val OVERVIEW = "overview"
    const val DOCTORS = "doctors"
    const val BILLING = "billing"
    const val ADD_DOCTOR = "add_doctor"
}

@Composable
fun OrgShell(onLogout: () -> Unit) {
    val vm: OrgViewModel = hiltViewModel()
    val navController = rememberNavController()
    val widthDp = LocalConfiguration.current.screenWidthDp
    val sizeClass = if (widthDp < 600) WindowWidthSizeClass.Compact else WindowWidthSizeClass.Medium

    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route ?: OrgRoutes.OVERVIEW
    val selectedTab = if (currentRoute == OrgRoutes.ADD_DOCTOR) OrgRoutes.DOCTORS else currentRoute

    PortalScaffold(
        items = tabs,
        selectedRoute = selectedTab,
        onSelect = { route ->
            navController.navigate(route) {
                popUpTo(navController.graph.findStartDestination().id) { saveState = true }
                launchSingleTop = true
                restoreState = true
            }
        },
        widthSizeClass = sizeClass,
    ) { inner ->
        NavHost(navController = navController, startDestination = OrgRoutes.OVERVIEW) {
            composable(OrgRoutes.OVERVIEW) { OrgOverviewScreen(vm, onLogout, inner) }
            composable(OrgRoutes.DOCTORS) { OrgDoctorsScreen(vm, onAdd = { navController.navigate(OrgRoutes.ADD_DOCTOR) }, inner) }
            composable(OrgRoutes.BILLING) { OrgBillingScreen(vm, inner) }
            composable(OrgRoutes.ADD_DOCTOR) { OrgAddDoctorScreen(vm, onDone = { navController.popBackStack() }, inner) }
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
private fun OrgDoctorsScreen(vm: OrgViewModel, onAdd: () -> Unit, modifier: Modifier) {
    val doctors by vm.doctors.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text("Doctors", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
            CcButton("+ Add", onAdd, size = CcButtonSize.SM, variant = CcButtonVariant.SOFT)
        }
        AsyncContent(doctors, onRetry = vm::refreshAll) { list ->
            if (list.isEmpty()) Text("No doctors.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            else LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                items(list, key = { it.id }) { DoctorRow(it, vm) }
            }
        }
    }
}

@Composable
private fun DoctorRow(d: OrgDoctor, vm: OrgViewModel) {
    val cc = LocalCcColors.current
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    CcCard(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(d.name ?: "Doctor", style = MaterialTheme.typography.titleMedium, color = cc.heading, fontWeight = FontWeight.SemiBold)
                Text(
                    listOfNotNull(d.spec, d.chambers.firstOrNull()?.name, if (d.external) "external" else null).joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall, color = cc.muted,
                )
            }
            CcButton(
                if (busy) "…" else if (d.active) "Suspend" else "Activate",
                {
                    busy = true; error = null
                    vm.setDoctorActive(d.id, !d.active) { err ->
                        busy = false
                        error = err
                    }
                },
                size = CcButtonSize.SM,
                variant = if (d.active) CcButtonVariant.GHOST else CcButtonVariant.SOFT,
                enabled = !busy,
            )
        }
        error?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.danger) }
    }
}

@Composable
private fun OrgAddDoctorScreen(vm: OrgViewModel, onDone: () -> Unit, modifier: Modifier) {
    val cc = LocalCcColors.current
    var name by rememberSaveable { mutableStateOf("") }
    var phone by rememberSaveable { mutableStateOf("") }
    var specialty by rememberSaveable { mutableStateOf("") }
    var bmdc by rememberSaveable { mutableStateOf("") }
    var email by rememberSaveable { mutableStateOf("") }
    var password by rememberSaveable { mutableStateOf("") }
    var chamberName by rememberSaveable { mutableStateOf("") }
    var city by rememberSaveable { mutableStateOf("") }
    var address by rememberSaveable { mutableStateOf("") }
    var schedule by rememberSaveable { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    Column(
        modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(CcSpacing.lg),
        verticalArrangement = Arrangement.spacedBy(CcSpacing.sm),
    ) {
        TextButton(onClick = onDone) { Text("← Back") }
        Text("Add doctor", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        Text("Adds a doctor seat to your organization and creates their first chamber.", style = MaterialTheme.typography.bodySmall, color = cc.muted)

        CcTextField(name, { name = it }, "Full name")
        CcTextField(phone, { phone = it }, "Mobile (login ID)")
        CcTextField(specialty, { specialty = it }, "Specialty")
        CcTextField(bmdc, { bmdc = it }, "BMDC number (optional)")
        CcTextField(email, { email = it }, "Email (optional)")
        CcTextField(password, { password = it }, "Password (leave blank if doctor already has an account)", isPassword = true)

        Text("First chamber", style = MaterialTheme.typography.titleMedium, color = cc.heading)
        CcTextField(chamberName, { chamberName = it }, "Chamber name")
        CcTextField(city, { city = it }, "City")
        CcTextField(address, { address = it }, "Address")
        CcTextField(schedule, { schedule = it }, "Schedule (e.g. Sat–Thu · 6–9 PM)")

        CcButton(
            if (busy) "Adding…" else "Add doctor",
            {
                if (name.trim().length < 2 || phone.trim().length < 6 || specialty.trim().length < 2 ||
                    chamberName.trim().length < 2 || city.trim().length < 2 || address.trim().length < 2 || schedule.trim().length < 2
                ) {
                    error = "Fill in name, mobile, specialty and all chamber fields."
                    return@CcButton
                }
                busy = true; error = null
                vm.addDoctor(
                    CreateOrgDoctorRequest(
                        name = name.trim(),
                        phone = phone.trim(),
                        specialty = specialty.trim(),
                        chamber = OrgChamberInput(chamberName.trim(), city.trim(), address.trim(), schedule.trim()),
                        password = password.trim().ifBlank { null },
                        email = email.trim().ifBlank { null },
                        bmdc = bmdc.trim().ifBlank { null },
                    ),
                ) { err ->
                    busy = false
                    if (err == null) onDone() else error = err
                }
            },
            Modifier.fillMaxWidth(),
            enabled = !busy,
        )
        error?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.danger) }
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
