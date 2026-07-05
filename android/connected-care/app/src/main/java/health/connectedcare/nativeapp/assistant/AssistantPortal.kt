package health.connectedcare.nativeapp.assistant

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.automirrored.filled.Chat
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.automirrored.filled.Help
import androidx.compose.material.icons.filled.People
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material.icons.filled.Upload
import androidx.compose.runtime.Composable
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewmodel.compose.viewModel
import health.connectedcare.nativeapp.data.assistant.AssistantRepository
import health.connectedcare.nativeapp.navigation.PortalDestination
import health.connectedcare.nativeapp.ui.HelpFaqScreen

@Composable
private inline fun <reified VM : ViewModel> rememberVm(crossinline create: () -> VM): VM =
    viewModel(factory = object : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T = create() as T
    })

@Composable
fun assistantPortalDestinations(container: AssistantContainer): List<PortalDestination> {
    val repo: AssistantRepository = container.repository
    return listOf(
        PortalDestination("assistant_dashboard", "Dashboard", Icons.Filled.Dashboard, showInBottomNav = true) {
            AssistantDashboardScreen(
                vm = rememberVm { AssistantDashboardViewModel(repo) },
                quickAddVm = rememberVm { AssistantPatientsViewModel(repo) },
            )
        },
        PortalDestination("assistant_queue", "Queue", Icons.Filled.Groups, showInBottomNav = true) {
            AssistantQueueScreen(vm = rememberVm { AssistantQueueViewModel(repo) })
        },
        PortalDestination("assistant_patients", "Patients", Icons.Filled.People, showInBottomNav = true) {
            AssistantPatientsScreen(vm = rememberVm { AssistantPatientsViewModel(repo) })
        },
        PortalDestination("assistant_register", "Register Patient", Icons.Filled.PersonAdd) {
            AssistantRegisterScreen(vm = rememberVm { RegisterPatientViewModel(repo) })
        },
        PortalDestination("assistant_appointments", "Appointments", Icons.Filled.CalendarMonth, showInBottomNav = true) {
            AssistantAppointmentsScreen(vm = rememberVm { AssistantAppointmentsViewModel(repo) })
        },
        PortalDestination("assistant_messages", "Messages", Icons.AutoMirrored.Filled.Chat) {
            AssistantMessagesScreen(vm = rememberVm { AssistantMessagesViewModel(repo) })
        },
        PortalDestination("assistant_reports", "Upload Reports", Icons.Filled.Upload) {
            AssistantReportsScreen(vm = rememberVm { AssistantReportsViewModel(repo) })
        },
        PortalDestination("assistant_help", "Help & FAQ", Icons.AutoMirrored.Filled.Help) {
            HelpFaqScreen()
        },
    )
}
