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
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalConfiguration
import androidx.hilt.navigation.compose.hiltViewModel
import health.connectedcare.app.ui.shell.NavItem
import health.connectedcare.app.ui.shell.PortalScaffold

private val tabs = listOf(
    NavItem("home", "Home", Icons.Filled.Dashboard),
    NavItem("queue", "Queue", Icons.AutoMirrored.Filled.List),
    NavItem("patients", "Patients", Icons.Filled.Groups),
    NavItem("register", "Register", Icons.Filled.PersonAdd),
    NavItem("visits", "Visits", Icons.Filled.CalendarMonth),
    NavItem("more", "More", Icons.Filled.MoreHoriz),
)

@Composable
fun AssistantShell(onLogout: () -> Unit) {
    val vm: AssistantViewModel = hiltViewModel()
    var route by rememberSaveable { mutableStateOf("home") }
    val widthDp = LocalConfiguration.current.screenWidthDp
    val sizeClass = if (widthDp < 600) WindowWidthSizeClass.Compact else WindowWidthSizeClass.Medium

    val subRoutes = setOf("billing", "settings", "faq")
    if (route in subRoutes) {
        PortalScaffold(items = tabs, selectedRoute = "more", onSelect = { route = it }, widthSizeClass = sizeClass) { inner ->
            when (route) {
                "billing" -> AssistantBillingScreen(vm, inner)
                "settings" -> AssistantSettingsScreen(vm, inner)
                "faq" -> AssistantFaqScreen(inner)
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
            "home" -> AssistantHomeScreen(vm, inner)
            "queue" -> AssistantQueueScreen(vm, inner)
            "patients" -> AssistantPatientsScreen(vm, inner)
            "register" -> RegisterPatientScreen(vm, inner)
            "visits" -> AssistantVisitsScreen(vm, inner)
            "more" -> AssistantMoreScreen(vm, onLogout, onNav = { route = it }, inner)
        }
    }
}
