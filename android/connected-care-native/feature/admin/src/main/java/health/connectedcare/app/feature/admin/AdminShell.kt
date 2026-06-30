package health.connectedcare.app.feature.admin

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.MedicalServices
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material3.windowsizeclass.WindowWidthSizeClass
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalConfiguration
import androidx.hilt.navigation.compose.hiltViewModel
import health.connectedcare.app.ui.shell.NavItem
import health.connectedcare.app.ui.shell.PortalScaffold

private val tabs = listOf(
    NavItem("home", "Home", Icons.Filled.Dashboard),
    NavItem("patients", "Patients", Icons.Filled.Groups),
    NavItem("doctors", "Doctors", Icons.Filled.MedicalServices),
    NavItem("visits", "Visits", Icons.Filled.CalendarMonth),
    NavItem("more", "More", Icons.Filled.MoreHoriz),
)

@Composable
fun AdminShell(onLogout: () -> Unit) {
    val vm: AdminViewModel = hiltViewModel()
    var route by rememberSaveable { mutableStateOf("home") }
    val widthDp = LocalConfiguration.current.screenWidthDp
    val sizeClass = if (widthDp < 600) WindowWidthSizeClass.Compact else WindowWidthSizeClass.Medium

    val subRoutes = setOf("analytics", "staff", "chambers", "drugs", "payments", "audit", "messages",
        "prescriptions", "loginlogs", "blood", "billing", "settings", "faq")

    if (route in subRoutes) {
        PortalScaffold(items = tabs, selectedRoute = "more", onSelect = { route = it }, widthSizeClass = sizeClass) { inner ->
            when (route) {
                "analytics" -> AdminAnalyticsScreen(vm, inner)
                "staff" -> AdminStaffScreen(vm, inner)
                "chambers" -> AdminChambersScreen(vm, inner)
                "drugs" -> AdminDrugsScreen(vm, inner)
                "payments" -> AdminPaymentsScreen(vm, inner)
                "audit" -> AdminAuditScreen(vm, inner)
                "messages" -> AdminMessagesScreen(vm, inner)
                "prescriptions" -> AdminPrescriptionsScreen(vm, inner)
                "loginlogs" -> AdminLoginLogsScreen(vm, inner)
                "blood" -> AdminBloodScreen(vm, inner)
                "billing" -> AdminBillingScreen(vm, inner)
                "settings" -> AdminSettingsScreen(vm, inner)
                "faq" -> AdminFaqScreen(inner)
            }
        }
        return
    }

    PortalScaffold(
        items = tabs,
        selectedRoute = route,
        onSelect = { route = it },
        widthSizeClass = sizeClass,
    ) { inner ->
        when (route) {
            "home" -> AdminHomeScreen(vm, inner)
            "patients" -> AdminPatientsScreen(vm, inner)
            "doctors" -> AdminDoctorsScreen(vm, inner)
            "visits" -> AdminVisitsScreen(vm, inner)
            "more" -> AdminMoreScreen(onLogout, onNav = { route = it }, inner)
        }
    }
}
