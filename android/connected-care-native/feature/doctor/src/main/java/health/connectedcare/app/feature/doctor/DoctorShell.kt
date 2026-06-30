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
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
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
    NavItem("visits", "Visits", Icons.Filled.CalendarMonth),
    NavItem("more", "More", Icons.Filled.MoreHoriz),
)

@Composable
fun DoctorShell(onLogout: () -> Unit) {
    val vm: DoctorViewModel = hiltViewModel()
    var route by rememberSaveable { mutableStateOf("home") }
    var prescribePatientId by remember { mutableStateOf<String?>(null) }
    val widthDp = LocalConfiguration.current.screenWidthDp
    val sizeClass = if (widthDp < 600) WindowWidthSizeClass.Compact else WindowWidthSizeClass.Medium

    if (route == "prescribe" || route == "prescribe_walkin") {
        PortalScaffold(items = tabs, selectedRoute = "queue", onSelect = { route = it }, widthSizeClass = sizeClass) { inner ->
            DoctorPrescribeScreen(
                patientId = prescribePatientId,
                vm = vm,
                onBack = { route = "queue" },
                modifier = inner,
            )
        }
        return
    }

    val subRoutes = setOf("chambers", "followups", "analytics", "assistants", "messages", "profile", "billing", "settings", "faq", "aichat")
    if (route in subRoutes) {
        PortalScaffold(items = tabs, selectedRoute = "more", onSelect = { route = it }, widthSizeClass = sizeClass) { inner ->
            when (route) {
                "chambers" -> DoctorChambersScreen(vm, inner)
                "followups" -> DoctorFollowUpsScreen(vm, inner)
                "analytics" -> DoctorAnalyticsScreen(vm, inner)
                "assistants" -> DoctorAssistantsScreen(vm, inner)
                "messages" -> DoctorMessagesScreen(vm, inner)
                "profile" -> DoctorProfileScreen(vm, inner)
                "billing" -> DoctorBillingScreen(vm, inner)
                "settings" -> DoctorSettingsScreen(vm, inner)
                "faq" -> DoctorFaqScreen(vm, inner)
                "aichat" -> DoctorAiChatScreen(vm, inner)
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
            "home" -> DoctorHomeScreen(vm, inner)
            "queue" -> DoctorQueueScreen(vm, onPrescribe = { pid ->
                prescribePatientId = pid
                route = "prescribe"
            }, inner)
            "patients" -> DoctorPatientsScreen(vm, inner)
            "visits" -> DoctorVisitsScreen(vm, inner)
            "more" -> DoctorMoreScreen(vm, onLogout, onNav = { sub ->
                if (sub == "prescribe") {
                    prescribePatientId = null
                    route = "prescribe"
                } else {
                    route = sub
                }
            }, inner)
        }
    }
}
