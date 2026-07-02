package health.connectedcare.nativeapp.backend

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Business
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.Login
import androidx.compose.material.icons.filled.Payments
import androidx.compose.material.icons.filled.People
import androidx.compose.runtime.Composable
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewmodel.compose.viewModel
import health.connectedcare.nativeapp.data.backend.BackendRepository
import health.connectedcare.nativeapp.navigation.PortalDestination

@Composable
private inline fun <reified VM : ViewModel> rememberVm(crossinline create: () -> VM): VM =
    viewModel(factory = object : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T = create() as T
    })

@Composable
fun backendPortalDestinations(container: BackendContainer): List<PortalDestination> {
    val repo: BackendRepository = container.repository
    return listOf(
        PortalDestination("backend_overview", "Overview", Icons.Filled.Dashboard) {
            BackendOverviewScreen(vm = rememberVm { BackendOverviewViewModel(repo) })
        },
        PortalDestination("backend_orgs", "Organizations", Icons.Filled.Business) {
            BackendOrgsScreen(vm = rememberVm { BackendOrgsViewModel(repo) })
        },
        PortalDestination("backend_users", "Users", Icons.Filled.People) {
            BackendUsersScreen(vm = rememberVm { BackendUsersViewModel(repo) })
        },
        PortalDestination("backend_payments", "Payments", Icons.Filled.Payments) {
            BackendPaymentsScreen(vm = rememberVm { BackendPaymentsViewModel(repo) })
        },
        PortalDestination("backend_logins", "Login logs", Icons.Filled.Login) {
            BackendLoginLogsScreen(vm = rememberVm { BackendLoginLogsViewModel(repo) })
        },
        PortalDestination("backend_audit", "Audit", Icons.Filled.History) {
            BackendAuditScreen(vm = rememberVm { BackendAuditViewModel(repo) })
        },
    )
}
