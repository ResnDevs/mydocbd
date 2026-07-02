package health.connectedcare.nativeapp.patient

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Medication
import androidx.compose.material.icons.filled.Person
import androidx.compose.runtime.Composable
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewmodel.compose.viewModel
import health.connectedcare.nativeapp.data.patient.PatientRepository
import health.connectedcare.nativeapp.navigation.PortalDestination

@Composable
private inline fun <reified VM : ViewModel> rememberVm(crossinline create: () -> VM): VM =
    viewModel(factory = object : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T = create() as T
    })

object PatientRoutes {
    const val HOME = "patient_home"
    const val MEDICINES = "patient_medicines"
    const val PRESCRIPTIONS = "patient_prescriptions"
    const val APPOINTMENTS = "patient_appointments"
    const val PROFILE = "patient_profile"
}

@Composable
fun patientPortalDestinations(container: PatientContainer): List<PortalDestination> {
    val repo: PatientRepository = container.repository
    return listOf(
        PortalDestination(PatientRoutes.HOME, "Home", Icons.Filled.Home) {
            PatientHomeScreen(vm = rememberVm { HomeViewModel(repo) })
        },
        PortalDestination(PatientRoutes.MEDICINES, "Medicines", Icons.Filled.Medication) {
            PatientMedicinesScreen(vm = rememberVm { MedicinesViewModel(repo) })
        },
        PortalDestination(PatientRoutes.PRESCRIPTIONS, "Prescriptions", Icons.Filled.Description) {
            PatientPrescriptionsScreen(vm = rememberVm { PatientPrescriptionsViewModel(repo) })
        },
        PortalDestination(PatientRoutes.APPOINTMENTS, "Appointments", Icons.Filled.CalendarMonth) {
            PatientAppointmentsScreen(vm = rememberVm { PatientAppointmentsViewModel(repo) })
        },
        PortalDestination(PatientRoutes.PROFILE, "Profile", Icons.Filled.Person) {
            PatientProfileScreen(vm = rememberVm { PatientProfileViewModel(repo) })
        },
    )
}
