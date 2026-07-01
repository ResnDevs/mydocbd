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
import androidx.compose.ui.platform.LocalConfiguration
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import health.connectedcare.app.ui.shell.NavItem
import health.connectedcare.app.ui.shell.PortalScaffold

private object AdminRoutes {
    const val HOME = "home"
    const val PATIENTS = "patients"
    const val DOCTORS = "doctors"
    const val VISITS = "visits"
    const val MORE = "more"
    const val ANALYTICS = "analytics"
    const val STAFF = "staff"
    const val CHAMBERS = "chambers"
    const val DRUGS = "drugs"
    const val PAYMENTS = "payments"
    const val AUDIT = "audit"
    const val MESSAGES = "messages"
    const val PRESCRIPTIONS = "prescriptions"
    const val LOGINLOGS = "loginlogs"
    const val BLOOD = "blood"
    const val BILLING = "billing"
    const val SETTINGS = "settings"
    const val FAQ = "faq"
}

private val moreSubRoutes = setOf(
    AdminRoutes.ANALYTICS, AdminRoutes.STAFF, AdminRoutes.CHAMBERS, AdminRoutes.DRUGS,
    AdminRoutes.PAYMENTS, AdminRoutes.AUDIT, AdminRoutes.MESSAGES, AdminRoutes.PRESCRIPTIONS,
    AdminRoutes.LOGINLOGS, AdminRoutes.BLOOD, AdminRoutes.BILLING, AdminRoutes.SETTINGS, AdminRoutes.FAQ,
)

private val tabs = listOf(
    NavItem(AdminRoutes.HOME, "Home", Icons.Filled.Dashboard),
    NavItem(AdminRoutes.PATIENTS, "Patients", Icons.Filled.Groups),
    NavItem(AdminRoutes.DOCTORS, "Doctors", Icons.Filled.MedicalServices),
    NavItem(AdminRoutes.VISITS, "Visits", Icons.Filled.CalendarMonth),
    NavItem(AdminRoutes.MORE, "More", Icons.Filled.MoreHoriz),
)

@Composable
fun AdminShell(onLogout: () -> Unit) {
    val vm: AdminViewModel = hiltViewModel()
    val navController = rememberNavController()
    val widthDp = LocalConfiguration.current.screenWidthDp
    val sizeClass = if (widthDp < 600) WindowWidthSizeClass.Compact else WindowWidthSizeClass.Medium

    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route ?: AdminRoutes.HOME
    val selectedTab = if (currentRoute in moreSubRoutes) AdminRoutes.MORE else currentRoute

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
        NavHost(navController = navController, startDestination = AdminRoutes.HOME) {
            composable(AdminRoutes.HOME) { AdminHomeScreen(vm, inner) }
            composable(AdminRoutes.PATIENTS) { AdminPatientsScreen(vm, inner) }
            composable(AdminRoutes.DOCTORS) { AdminDoctorsScreen(vm, inner) }
            composable(AdminRoutes.VISITS) { AdminVisitsScreen(vm, inner) }
            composable(AdminRoutes.MORE) { AdminMoreScreen(onLogout, onNav = { navController.navigate(it) }, inner) }
            composable(AdminRoutes.ANALYTICS) { AdminAnalyticsScreen(vm, inner) }
            composable(AdminRoutes.STAFF) { AdminStaffScreen(vm, inner) }
            composable(AdminRoutes.CHAMBERS) { AdminChambersScreen(vm, inner) }
            composable(AdminRoutes.DRUGS) { AdminDrugsScreen(vm, inner) }
            composable(AdminRoutes.PAYMENTS) { AdminPaymentsScreen(vm, inner) }
            composable(AdminRoutes.AUDIT) { AdminAuditScreen(vm, inner) }
            composable(AdminRoutes.MESSAGES) { AdminMessagesScreen(vm, inner) }
            composable(AdminRoutes.PRESCRIPTIONS) { AdminPrescriptionsScreen(vm, inner) }
            composable(AdminRoutes.LOGINLOGS) { AdminLoginLogsScreen(vm, inner) }
            composable(AdminRoutes.BLOOD) { AdminBloodScreen(vm, inner) }
            composable(AdminRoutes.BILLING) { AdminBillingScreen(vm, inner) }
            composable(AdminRoutes.SETTINGS) { AdminSettingsScreen(vm, inner) }
            composable(AdminRoutes.FAQ) { AdminFaqScreen(inner) }
        }
    }
}
