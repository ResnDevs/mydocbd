package health.connectedcare.nativeapp.backend

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Bloodtype
import androidx.compose.material.icons.filled.Business
import androidx.compose.material.icons.filled.Backup
import androidx.compose.material.icons.filled.Campaign
import androidx.compose.material.icons.filled.CardMembership
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Sms
import androidx.compose.material.icons.filled.Flag
import androidx.compose.material.icons.automirrored.filled.Help
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.Hub
import androidx.compose.material.icons.automirrored.filled.Login
import androidx.compose.material.icons.filled.MedicalServices
import androidx.compose.material.icons.filled.Payments
import androidx.compose.material.icons.filled.People
import androidx.compose.runtime.Composable
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewmodel.compose.viewModel
import health.connectedcare.nativeapp.data.backend.BackendRepository
import health.connectedcare.nativeapp.navigation.PortalDestination
import health.connectedcare.nativeapp.ui.HelpFaqScreen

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
        PortalDestination("backend_overview", "Overview", Icons.Filled.Dashboard, showInBottomNav = true) {
            BackendOverviewScreen(vm = rememberVm { BackendOverviewViewModel(repo) })
        },
        PortalDestination("backend_orgs", "Organizations", Icons.Filled.Business, showInBottomNav = true) {
            BackendOrgsScreen(vm = rememberVm { BackendOrgsViewModel(repo) })
        },
        PortalDestination("backend_users", "Users", Icons.Filled.People, showInBottomNav = true) {
            BackendUsersScreen(vm = rememberVm { BackendUsersViewModel(repo) })
        },
        PortalDestination("backend_payments", "Payments", Icons.Filled.Payments, showInBottomNav = true) {
            BackendPaymentsScreen(vm = rememberVm { BackendPaymentsViewModel(repo) })
        },
        PortalDestination("backend_logins", "Login logs", Icons.AutoMirrored.Filled.Login) {
            BackendLoginLogsScreen(vm = rememberVm { BackendLoginLogsViewModel(repo) })
        },
        PortalDestination("backend_doctors", "Doctors", Icons.Filled.MedicalServices) {
            BackendDoctorsScreen(vm = rememberVm { BackendDoctorsViewModel(repo) })
        },
        PortalDestination("backend_plans", "Plans", Icons.Filled.CardMembership) {
            BackendPlansScreen(vm = rememberVm { BackendPlansViewModel(repo) })
        },
        PortalDestination("backend_integrations", "Integrations", Icons.Filled.Hub) {
            BackendIntegrationsScreen(vm = rememberVm { BackendIntegrationsViewModel(repo) })
        },
        PortalDestination("backend_blood", "Blood donors", Icons.Filled.Bloodtype) {
            BackendBloodScreen(vm = rememberVm { BackendBloodViewModel(repo) })
        },
        PortalDestination("backend_flags", "Feature flags", Icons.Filled.Flag) {
            BackendFlagsScreen(vm = rememberVm { BackendFlagsViewModel(repo) })
        },
        PortalDestination("backend_backups", "Backups", Icons.Filled.Backup) {
            BackendBackupsScreen(vm = rememberVm { BackendBackupsViewModel(repo) })
        },
        PortalDestination("backend_rx", "Prescriptions", Icons.Filled.Description) {
            BackendPrescriptionsScreen(vm = rememberVm { BackendRxViewModel(repo) })
        },
        PortalDestination("backend_patients", "Patients", Icons.Filled.People) {
            BackendPatientsScreen(vm = rememberVm { BackendPatientsViewModel(repo) })
        },
        PortalDestination("backend_broadcast", "Broadcast", Icons.Filled.Campaign) {
            BackendBroadcastScreen(vm = rememberVm { BackendBroadcastViewModel(repo) })
        },
        PortalDestination("backend_templates", "SMS templates", Icons.Filled.Sms) {
            BackendTemplatesScreen(vm = rememberVm { BackendTemplatesViewModel(repo) })
        },
        PortalDestination("backend_notifications", "Notifications", Icons.Filled.Notifications) {
            BackendNotificationsScreen(vm = rememberVm { BackendNotificationsViewModel(repo) })
        },
        PortalDestination("backend_audit", "Audit", Icons.Filled.History) {
            BackendAuditScreen(vm = rememberVm { BackendAuditViewModel(repo) })
        },
        PortalDestination("backend_help", "Help & FAQ", Icons.AutoMirrored.Filled.Help) {
            HelpFaqScreen()
        },
    )
}
