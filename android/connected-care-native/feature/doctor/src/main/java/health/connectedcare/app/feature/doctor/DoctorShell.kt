package health.connectedcare.app.feature.doctor

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.List
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material3.windowsizeclass.WindowWidthSizeClass
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.platform.LocalConfiguration
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import health.connectedcare.app.ui.shell.NavItem
import health.connectedcare.app.ui.shell.PortalScaffold

private object DoctorRoutes {
    const val HOME = "home"
    const val QUEUE = "queue"
    const val PATIENTS = "patients"
    const val VISITS = "visits"
    const val MORE = "more"
    const val CHAMBERS = "chambers"
    const val FOLLOWUPS = "followups"
    const val ANALYTICS = "analytics"
    const val ASSISTANTS = "assistants"
    const val MESSAGES = "messages"
    const val PROFILE = "profile"
    const val BILLING = "billing"
    const val SETTINGS = "settings"
    const val FAQ = "faq"
    const val AICHAT = "aichat"
    const val PRESCRIBE = "prescribe"
}

private val tabs = listOf(
    NavItem(DoctorRoutes.HOME, "Home", Icons.Filled.Dashboard),
    NavItem(DoctorRoutes.QUEUE, "Queue", Icons.AutoMirrored.Filled.List),
    NavItem(DoctorRoutes.PATIENTS, "Patients", Icons.Filled.Groups),
    NavItem(DoctorRoutes.VISITS, "Visits", Icons.Filled.CalendarMonth),
    NavItem(DoctorRoutes.MORE, "More", Icons.Filled.MoreHoriz),
)

/** Sub-screens reached from "More" (and prescribe, reached from Queue) highlight their parent tab. */
private fun parentTabFor(route: String?): String = when (route) {
    DoctorRoutes.QUEUE, DoctorRoutes.PRESCRIBE -> DoctorRoutes.QUEUE
    DoctorRoutes.PATIENTS -> DoctorRoutes.PATIENTS
    DoctorRoutes.VISITS -> DoctorRoutes.VISITS
    DoctorRoutes.HOME -> DoctorRoutes.HOME
    else -> DoctorRoutes.MORE
}

@Composable
fun DoctorShell(onLogout: () -> Unit) {
    val vm: DoctorViewModel = hiltViewModel()
    val navController = rememberNavController()
    val widthDp = LocalConfiguration.current.screenWidthDp
    val sizeClass = if (widthDp < 600) WindowWidthSizeClass.Compact else WindowWidthSizeClass.Medium

    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route?.substringBefore("?")
    val selectedTab = parentTabFor(currentRoute)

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
        NavHost(navController = navController, startDestination = DoctorRoutes.HOME) {
            composable(DoctorRoutes.HOME) { DoctorHomeScreen(vm, inner) }
            composable(DoctorRoutes.QUEUE) {
                DoctorQueueScreen(
                    vm = vm,
                    onPrescribe = { pid ->
                        val target = if (pid != null) "${DoctorRoutes.PRESCRIBE}?patientId=$pid" else DoctorRoutes.PRESCRIBE
                        navController.navigate(target)
                    },
                    modifier = inner,
                )
            }
            composable(DoctorRoutes.PATIENTS) { DoctorPatientsScreen(vm, inner) }
            composable(DoctorRoutes.VISITS) { DoctorVisitsScreen(vm, inner) }
            composable(DoctorRoutes.MORE) {
                DoctorMoreScreen(
                    vm = vm,
                    onLogout = onLogout,
                    onNav = { sub -> navController.navigate(sub) },
                    modifier = inner,
                )
            }
            composable(DoctorRoutes.CHAMBERS) { DoctorChambersScreen(vm, inner) }
            composable(DoctorRoutes.FOLLOWUPS) { DoctorFollowUpsScreen(vm, inner) }
            composable(DoctorRoutes.ANALYTICS) { DoctorAnalyticsScreen(vm, inner) }
            composable(DoctorRoutes.ASSISTANTS) { DoctorAssistantsScreen(vm, inner) }
            composable(DoctorRoutes.MESSAGES) { DoctorMessagesScreen(vm, inner) }
            composable(DoctorRoutes.PROFILE) { DoctorProfileScreen(vm, inner) }
            composable(DoctorRoutes.BILLING) { DoctorBillingScreen(vm, inner) }
            composable(DoctorRoutes.SETTINGS) { DoctorSettingsScreen(vm, inner) }
            composable(DoctorRoutes.FAQ) { DoctorFaqScreen(vm, inner) }
            composable(DoctorRoutes.AICHAT) { DoctorAiChatScreen(vm, inner) }
            composable(
                route = "${DoctorRoutes.PRESCRIBE}?patientId={patientId}",
                arguments = listOf(
                    navArgument("patientId") {
                        type = NavType.StringType
                        nullable = true
                        defaultValue = null
                    },
                ),
            ) { entry ->
                DoctorPrescribeScreen(
                    patientId = entry.arguments?.getString("patientId"),
                    vm = vm,
                    onBack = { navController.popBackStack() },
                    modifier = inner,
                )
            }
        }
    }
}
