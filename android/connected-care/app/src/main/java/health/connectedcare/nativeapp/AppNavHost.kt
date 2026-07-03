package health.connectedcare.nativeapp

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Settings
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import health.connectedcare.nativeapp.auth.AuthNavHost
import health.connectedcare.nativeapp.doctor.DoctorContainer
import health.connectedcare.nativeapp.doctor.doctorPortalDestinations
import health.connectedcare.nativeapp.patient.PatientContainer
import health.connectedcare.nativeapp.patient.patientPortalDestinations
import health.connectedcare.nativeapp.assistant.AssistantContainer
import health.connectedcare.nativeapp.assistant.assistantPortalDestinations
import health.connectedcare.nativeapp.org.OrgContainer
import health.connectedcare.nativeapp.org.orgPortalDestinations
import health.connectedcare.nativeapp.admin.AdminContainer
import health.connectedcare.nativeapp.admin.adminPortalDestinations
import health.connectedcare.nativeapp.backend.BackendContainer
import health.connectedcare.nativeapp.backend.backendPortalDestinations
import health.connectedcare.nativeapp.model.UserRoles
import health.connectedcare.nativeapp.navigation.PortalDestination
import health.connectedcare.nativeapp.navigation.Routes
import health.connectedcare.nativeapp.navigation.RootNavHost
import health.connectedcare.nativeapp.network.AuthRepository
import health.connectedcare.nativeapp.network.SessionState
import health.connectedcare.nativeapp.ui.PlaceholderScreen
import health.connectedcare.nativeapp.ui.SettingsScreen
import kotlinx.coroutines.launch

@Composable
fun AppNavHost(container: AppContainer) {
    val state by container.sessionManager.state.collectAsState()
    val scope = rememberCoroutineScope()
    val context = LocalContext.current

    LaunchedEffect(Unit) {
        container.sessionManager.restore()
    }

    when (val s = state) {
        is SessionState.Unknown -> Box(Modifier.fillMaxSize()) {
            CircularProgressIndicator(modifier = Modifier.align(Alignment.Center))
        }
        is SessionState.Unauthenticated -> AuthNavHost(container.authRepository)
        is SessionState.Authenticated -> {
            val onLogout = { scope.launch { container.authRepository.logout() }; Unit }
            val authRepo = container.authRepository
            when (s.user.role) {
                UserRoles.DOCTOR -> {
                    val doctorContainer = remember { DoctorContainer(context) }
                    RootNavHost(
                        destinations = doctorPortalDestinations(doctorContainer) + settingsDestination(onLogout, authRepo),
                        headerTitle = s.user.name,
                        onLogout = onLogout,
                    )
                }
                UserRoles.PATIENT -> {
                    val patientContainer = remember { PatientContainer(context) }
                    RootNavHost(
                        destinations = patientPortalDestinations(patientContainer) + settingsDestination(onLogout, authRepo),
                        headerTitle = s.user.name,
                        onLogout = onLogout,
                    )
                }
                UserRoles.ASSISTANT -> {
                    val assistantContainer = remember { AssistantContainer(context) }
                    RootNavHost(
                        destinations = assistantPortalDestinations(assistantContainer) + settingsDestination(onLogout, authRepo),
                        headerTitle = s.user.name,
                        onLogout = onLogout,
                    )
                }
                UserRoles.ORG_OWNER -> {
                    val orgContainer = remember { OrgContainer(context) }
                    RootNavHost(
                        destinations = orgPortalDestinations(orgContainer) + settingsDestination(onLogout, authRepo),
                        headerTitle = s.user.name,
                        onLogout = onLogout,
                    )
                }
                UserRoles.ADMIN -> {
                    val adminContainer = remember { AdminContainer(context) }
                    RootNavHost(
                        destinations = adminPortalDestinations(adminContainer) + settingsDestination(onLogout, authRepo),
                        headerTitle = s.user.name,
                        onLogout = onLogout,
                    )
                }
                UserRoles.BACKEND_ADMIN -> {
                    val backendContainer = remember { BackendContainer(context) }
                    RootNavHost(
                        destinations = backendPortalDestinations(backendContainer) + settingsDestination(onLogout, authRepo),
                        headerTitle = s.user.name,
                        onLogout = onLogout,
                    )
                }
                else -> RootNavHost(
                    destinations = fallbackDestinations(),
                    headerTitle = s.user.name,
                    onLogout = onLogout,
                )
            }
        }
    }
}

private fun fallbackDestinations(): List<PortalDestination> = listOf(
    PortalDestination(Routes.HOME, "Home", Icons.Filled.Home) { PlaceholderScreen("Home") },
    PortalDestination(Routes.PROFILE, "Profile", Icons.Filled.Person) { PlaceholderScreen("Profile") },
    PortalDestination(Routes.SETTINGS, "Settings", Icons.Filled.Settings) { PlaceholderScreen("Settings") },
)

/** Shared Settings drawer item appended to every role — theme, change password, logout. */
private fun settingsDestination(onLogout: () -> Unit, authRepository: AuthRepository): PortalDestination =
    PortalDestination(Routes.SETTINGS, "Settings", Icons.Filled.Settings) {
        SettingsScreen(onLogout = onLogout, authRepository = authRepository)
    }
