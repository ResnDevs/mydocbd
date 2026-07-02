package health.connectedcare.nativeapp.assistant

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.People
import androidx.compose.runtime.Composable
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewmodel.compose.viewModel
import health.connectedcare.nativeapp.data.assistant.AssistantRepository
import health.connectedcare.nativeapp.navigation.PortalDestination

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
        PortalDestination("assistant_dashboard", "Dashboard", Icons.Filled.Dashboard) {
            AssistantDashboardScreen(vm = rememberVm { AssistantDashboardViewModel(repo) })
        },
        PortalDestination("assistant_queue", "Queue", Icons.Filled.Groups) {
            AssistantQueueScreen(vm = rememberVm { AssistantQueueViewModel(repo) })
        },
        PortalDestination("assistant_patients", "Patients", Icons.Filled.People) {
            AssistantPatientsScreen(vm = rememberVm { AssistantPatientsViewModel(repo) })
        },
    )
}
