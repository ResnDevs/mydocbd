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
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.hilt.navigation.compose.hiltViewModel
import health.connectedcare.app.ui.shell.NavItem
import health.connectedcare.app.ui.shell.PortalScaffold

private val tabs = listOf(
    NavItem("home", "Home", Icons.Filled.Home),
    NavItem("appointments", "Visits", Icons.Filled.CalendarMonth),
    NavItem("medicines", "Meds", Icons.Filled.Medication),
    NavItem("history", "History", Icons.Filled.History),
    NavItem("profile", "Profile", Icons.Filled.Person),
    NavItem("help", "Help", Icons.Filled.Help),
)

@Composable
fun PatientShell(onLogout: () -> Unit) {
    val vm: PatientViewModel = hiltViewModel()
    var route by rememberSaveable { mutableStateOf("home") }
    val widthDp = LocalConfiguration.current.screenWidthDp
    val sizeClass = if (widthDp < 600) WindowWidthSizeClass.Compact else WindowWidthSizeClass.Medium

    PortalScaffold(
        items = tabs,
        selectedRoute = route,
        onSelect = { route = it },
        widthSizeClass = sizeClass,
    ) { inner ->
        when (route) {
            "home" -> PatientHomeScreen(vm, inner)
            "appointments" -> AppointmentsScreen(vm, inner)
            "medicines" -> MedicinesScreen(vm, inner)
            "history" -> HistoryScreen(vm, inner)
            "profile" -> ProfileScreen(vm, onLogout, inner)
            "help" -> PatientHelpScreen(inner)
        }
    }
}
