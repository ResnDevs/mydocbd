package health.connectedcare.nativeapp.admin

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Badge
import androidx.compose.material.icons.filled.BarChart
import androidx.compose.material.icons.filled.Business
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.Medication
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Flag
import androidx.compose.material.icons.automirrored.filled.Help
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.MedicalServices
import androidx.compose.material.icons.filled.People
import androidx.compose.material.icons.filled.Star
import androidx.compose.runtime.Composable
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import health.connectedcare.nativeapp.data.admin.AdminRepository
import health.connectedcare.nativeapp.navigation.PortalDestination
import health.connectedcare.nativeapp.ui.HelpFaqScreen

@Composable
private inline fun <reified VM : ViewModel> rememberVm(crossinline create: () -> VM): VM =
    viewModel(factory = object : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T = create() as T
    })

@Composable
fun adminPortalDestinations(container: AdminContainer): List<PortalDestination> {
    val repo: AdminRepository = container.repository
    return listOf(
        PortalDestination("admin_dashboard", "Dashboard", Icons.Filled.Dashboard, showInBottomNav = true) {
            AdminDashboardScreen(vm = rememberVm { AdminDashboardViewModel(repo) })
        },
        PortalDestination("admin_patients", "Patients", Icons.Filled.People, showInBottomNav = true) {
            val nav = rememberNavController()
            NavHost(navController = nav, startDestination = "patients_list") {
                composable("patients_list") {
                    AdminPatientsScreen(
                        vm = rememberVm { AdminPatientsViewModel(repo) },
                        onOpenPatient = { id -> nav.navigate("patient/$id") },
                    )
                }
                composable("patient/{id}") { entry ->
                    AdminPatientDetailScreen(
                        vm = rememberVm { AdminPatientDetailViewModel(repo) },
                        patientId = entry.arguments?.getString("id").orEmpty(),
                    )
                }
            }
        },
        PortalDestination("admin_staff", "Staff", Icons.Filled.Badge, showInBottomNav = true) {
            AdminStaffScreen(vm = rememberVm { AdminStaffViewModel(repo) })
        },
        PortalDestination("admin_doctors", "Doctors", Icons.Filled.MedicalServices, showInBottomNav = true) {
            AdminDoctorsScreen(vm = rememberVm { AdminDoctorsViewModel(repo) })
        },
        PortalDestination("admin_prescriptions", "Prescriptions", Icons.Filled.Description) {
            AdminPrescriptionsScreen(vm = rememberVm { AdminPrescriptionsViewModel(repo) })
        },
        PortalDestination("admin_analytics", "Analytics", Icons.Filled.BarChart) {
            AdminAnalyticsScreen(vm = rememberVm { AdminAnalyticsViewModel(repo) })
        },
        PortalDestination("admin_reviews", "Reviews", Icons.Filled.Star) {
            AdminReviewsScreen(vm = rememberVm { AdminReviewsViewModel(repo) })
        },
        PortalDestination("admin_flags", "Feature flags", Icons.Filled.Flag) {
            AdminFlagsScreen(vm = rememberVm { AdminFlagsViewModel(repo) })
        },
        PortalDestination("admin_chambers", "Chambers", Icons.Filled.Business) {
            AdminChambersScreen(vm = rememberVm { AdminChambersViewModel(repo) })
        },
        PortalDestination("admin_drugs", "Medicine catalog", Icons.Filled.Medication) {
            AdminDrugsScreen(vm = rememberVm { AdminDrugsViewModel(repo) })
        },
        PortalDestination("admin_org", "Organization", Icons.Filled.Settings) {
            AdminOrgSettingsScreen(vm = rememberVm { AdminOrgSettingsViewModel(repo) })
        },
        PortalDestination("admin_audit", "Audit", Icons.Filled.History) {
            AdminAuditScreen(vm = rememberVm { AdminAuditViewModel(repo) })
        },
        PortalDestination("admin_help", "Help & FAQ", Icons.AutoMirrored.Filled.Help) {
            HelpFaqScreen()
        },
    )
}
