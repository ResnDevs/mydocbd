package health.connectedcare.app.feature.patient

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.Help
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Medication
import androidx.compose.material.icons.filled.Person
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

private object PatientRoutes {
    const val HOME = "home"
    const val APPOINTMENTS = "appointments"
    const val MEDICINES = "medicines"
    const val HISTORY = "history"
    const val PROFILE = "profile"
    const val HELP = "help"
}

private val tabs = listOf(
    NavItem(PatientRoutes.HOME, "Home", Icons.Filled.Home),
    NavItem(PatientRoutes.APPOINTMENTS, "Visits", Icons.Filled.CalendarMonth),
    NavItem(PatientRoutes.MEDICINES, "Meds", Icons.Filled.Medication),
    NavItem(PatientRoutes.HISTORY, "History", Icons.Filled.History),
    NavItem(PatientRoutes.PROFILE, "Profile", Icons.Filled.Person),
    NavItem(PatientRoutes.HELP, "Help", Icons.Filled.Help),
)

@Composable
fun PatientShell(onLogout: () -> Unit) {
    val vm: PatientViewModel = hiltViewModel()
    val navController = rememberNavController()
    val widthDp = LocalConfiguration.current.screenWidthDp
    val sizeClass = if (widthDp < 600) WindowWidthSizeClass.Compact else WindowWidthSizeClass.Medium

    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route ?: PatientRoutes.HOME

    PortalScaffold(
        items = tabs,
        selectedRoute = currentRoute,
        onSelect = { route ->
            navController.navigate(route) {
                popUpTo(navController.graph.findStartDestination().id) { saveState = true }
                launchSingleTop = true
                restoreState = true
            }
        },
        widthSizeClass = sizeClass,
    ) { inner ->
        NavHost(navController = navController, startDestination = PatientRoutes.HOME) {
            composable(PatientRoutes.HOME) { PatientHomeScreen(vm, inner) }
            composable(PatientRoutes.APPOINTMENTS) { AppointmentsScreen(vm, inner) }
            composable(PatientRoutes.MEDICINES) { MedicinesScreen(vm, inner) }
            composable(PatientRoutes.HISTORY) { HistoryScreen(vm, inner) }
            composable(PatientRoutes.PROFILE) { ProfileScreen(vm, onLogout, inner) }
            composable(PatientRoutes.HELP) { PatientHelpScreen(inner) }
        }
    }
}
