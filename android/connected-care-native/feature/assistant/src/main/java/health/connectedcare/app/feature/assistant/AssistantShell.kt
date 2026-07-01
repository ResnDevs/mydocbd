package health.connectedcare.app.feature.assistant

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.List
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material.icons.filled.PersonAdd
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

private object AssistantRoutes {
    const val HOME = "home"
    const val QUEUE = "queue"
    const val PATIENTS = "patients"
    const val REGISTER = "register"
    const val VISITS = "visits"
    const val MORE = "more"
    const val BILLING = "billing"
    const val SETTINGS = "settings"
    const val FAQ = "faq"
}

private val moreSubRoutes = setOf(AssistantRoutes.BILLING, AssistantRoutes.SETTINGS, AssistantRoutes.FAQ)

private val tabs = listOf(
    NavItem(AssistantRoutes.HOME, "Home", Icons.Filled.Dashboard),
    NavItem(AssistantRoutes.QUEUE, "Queue", Icons.AutoMirrored.Filled.List),
    NavItem(AssistantRoutes.PATIENTS, "Patients", Icons.Filled.Groups),
    NavItem(AssistantRoutes.REGISTER, "Register", Icons.Filled.PersonAdd),
    NavItem(AssistantRoutes.VISITS, "Visits", Icons.Filled.CalendarMonth),
    NavItem(AssistantRoutes.MORE, "More", Icons.Filled.MoreHoriz),
)

@Composable
fun AssistantShell(onLogout: () -> Unit) {
    val vm: AssistantViewModel = hiltViewModel()
    val navController = rememberNavController()
    val widthDp = LocalConfiguration.current.screenWidthDp
    val sizeClass = if (widthDp < 600) WindowWidthSizeClass.Compact else WindowWidthSizeClass.Medium

    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route ?: AssistantRoutes.HOME
    val selectedTab = if (currentRoute in moreSubRoutes) AssistantRoutes.MORE else currentRoute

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
        NavHost(navController = navController, startDestination = AssistantRoutes.HOME) {
            composable(AssistantRoutes.HOME) { AssistantHomeScreen(vm, inner) }
            composable(AssistantRoutes.QUEUE) { AssistantQueueScreen(vm, inner) }
            composable(AssistantRoutes.PATIENTS) { AssistantPatientsScreen(vm, inner) }
            composable(AssistantRoutes.REGISTER) { RegisterPatientScreen(vm, inner) }
            composable(AssistantRoutes.VISITS) { AssistantVisitsScreen(vm, inner) }
            composable(AssistantRoutes.MORE) { AssistantMoreScreen(vm, onLogout, onNav = { navController.navigate(it) }, inner) }
            composable(AssistantRoutes.BILLING) { AssistantBillingScreen(vm, inner) }
            composable(AssistantRoutes.SETTINGS) { AssistantSettingsScreen(vm, inner) }
            composable(AssistantRoutes.FAQ) { AssistantFaqScreen(inner) }
        }
    }
}
