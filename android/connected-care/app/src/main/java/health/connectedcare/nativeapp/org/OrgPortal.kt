package health.connectedcare.nativeapp.org

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.automirrored.filled.Help
import androidx.compose.material.icons.filled.Payments
import androidx.compose.material.icons.filled.People
import androidx.compose.runtime.Composable
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewmodel.compose.viewModel
import health.connectedcare.nativeapp.data.org.OrgRepository
import health.connectedcare.nativeapp.navigation.PortalDestination
import health.connectedcare.nativeapp.ui.HelpFaqScreen

@Composable
private inline fun <reified VM : ViewModel> rememberVm(crossinline create: () -> VM): VM =
    viewModel(factory = object : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T = create() as T
    })

@Composable
fun orgPortalDestinations(container: OrgContainer): List<PortalDestination> {
    val repo: OrgRepository = container.repository
    return listOf(
        PortalDestination("org_dashboard", "Dashboard", Icons.Filled.Dashboard, showInBottomNav = true) {
            OrgDashboardScreen(vm = rememberVm { OrgDashboardViewModel(repo) })
        },
        PortalDestination("org_doctors", "Doctors", Icons.Filled.People, showInBottomNav = true) {
            OrgDoctorsScreen(vm = rememberVm { OrgDoctorsViewModel(repo) })
        },
        PortalDestination("org_billing", "Billing", Icons.Filled.Payments, showInBottomNav = true) {
            OrgBillingScreen(vm = rememberVm { OrgBillingViewModel(repo) })
        },
        PortalDestination("org_help", "Help & FAQ", Icons.AutoMirrored.Filled.Help, showInBottomNav = true) {
            HelpFaqScreen()
        },
    )
}
