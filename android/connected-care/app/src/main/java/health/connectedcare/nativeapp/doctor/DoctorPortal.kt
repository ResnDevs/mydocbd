package health.connectedcare.nativeapp.doctor

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.People
import androidx.compose.runtime.Composable
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import health.connectedcare.nativeapp.data.doctor.DoctorRepository
import health.connectedcare.nativeapp.navigation.PortalDestination

/** Version-agnostic factory so `viewModel { }` works regardless of lifecycle version. */
@Composable
private inline fun <reified VM : ViewModel> rememberVm(crossinline create: () -> VM): VM =
    viewModel(factory = object : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T = create() as T
    })

object DoctorRoutes {
    const val DASHBOARD = "doctor_dashboard"
    const val QUEUE = "doctor_queue"
    const val PATIENTS = "doctor_patients"
    const val APPOINTMENTS = "doctor_appointments"

    // patients sub-graph
    const val PATIENTS_LIST = "patients_list"
    const val PATIENT_DETAIL = "patient/{id}"
    const val PRESCRIBE = "prescribe/{id}"
    fun patientDetail(id: String) = "patient/$id"
    fun prescribe(id: String) = "prescribe/$id"
}

@Composable
fun doctorPortalDestinations(container: DoctorContainer): List<PortalDestination> {
    val repo: DoctorRepository = container.repository
    return listOf(
        PortalDestination(DoctorRoutes.DASHBOARD, "Dashboard", Icons.Filled.Dashboard) {
            // We can't navigate the outer drawer NavHost to Queue directly from here,
            // so "Open queue" is a no-op hint; the drawer is the primary switch.
            DoctorDashboardScreen(vm = rememberVm { DashboardViewModel(repo) }, onOpenQueue = {})
        },
        PortalDestination(DoctorRoutes.QUEUE, "Queue", Icons.Filled.Groups) {
            DoctorQueueScreen(vm = rememberVm { QueueViewModel(repo) }, onOpenPatient = {})
        },
        PortalDestination(DoctorRoutes.PATIENTS, "Patients", Icons.Filled.People) {
            // Inner NavHost for list -> detail -> prescribe drill-in (real back stack).
            val nav = rememberNavController()
            NavHost(navController = nav, startDestination = DoctorRoutes.PATIENTS_LIST) {
                composable(DoctorRoutes.PATIENTS_LIST) {
                    DoctorPatientsScreen(
                        vm = rememberVm { PatientsViewModel(repo) },
                        onOpenPatient = { id -> nav.navigate(DoctorRoutes.patientDetail(id)) },
                    )
                }
                composable(DoctorRoutes.PATIENT_DETAIL) { entry ->
                    val id = entry.arguments?.getString("id").orEmpty()
                    DoctorPatientDetailScreen(
                        vm = rememberVm { PatientDetailViewModel(repo) },
                        patientId = id,
                        onPrescribe = { pid -> nav.navigate(DoctorRoutes.prescribe(pid)) },
                    )
                }
                composable(DoctorRoutes.PRESCRIBE) { entry ->
                    val id = entry.arguments?.getString("id").orEmpty()
                    DoctorPrescribeScreen(
                        vm = rememberVm { PrescribeViewModel(repo) },
                        patientId = id,
                        onDone = { nav.popBackStack(DoctorRoutes.PATIENTS_LIST, inclusive = false) },
                    )
                }
            }
        },
        PortalDestination(DoctorRoutes.APPOINTMENTS, "Appointments", Icons.Filled.CalendarMonth) {
            DoctorAppointmentsScreen(vm = rememberVm { AppointmentsViewModel(repo) })
        },
    )
}
