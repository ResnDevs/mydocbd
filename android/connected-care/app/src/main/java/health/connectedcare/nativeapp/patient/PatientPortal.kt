package health.connectedcare.nativeapp.patient

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Bloodtype
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.automirrored.filled.Help
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Medication
import androidx.compose.material.icons.filled.MonitorHeart
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.SmartToy
import androidx.compose.runtime.Composable
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewmodel.compose.viewModel
import health.connectedcare.nativeapp.data.patient.PatientRepository
import health.connectedcare.nativeapp.navigation.PortalDestination
import health.connectedcare.nativeapp.ui.HelpFaqScreen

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
        PortalDestination(PatientRoutes.HOME, "Home", Icons.Filled.Home, showInBottomNav = true) {
            PatientHomeScreen(vm = rememberVm { HomeViewModel(repo) })
        },
        PortalDestination(PatientRoutes.MEDICINES, "Medicines", Icons.Filled.Medication, showInBottomNav = true) {
            PatientMedicinesScreen(vm = rememberVm { MedicinesViewModel(repo) })
        },
        PortalDestination(PatientRoutes.PRESCRIPTIONS, "Prescriptions", Icons.Filled.Description, showInBottomNav = true) {
            PatientPrescriptionsScreen(vm = rememberVm { PatientPrescriptionsViewModel(repo) })
        },
        PortalDestination(PatientRoutes.APPOINTMENTS, "Appointments", Icons.Filled.CalendarMonth, showInBottomNav = true) {
            PatientAppointmentsScreen(vm = rememberVm { PatientAppointmentsViewModel(repo) })
        },
        PortalDestination("patient_history", "History", Icons.Filled.History) {
            PatientHistoryScreen(vm = rememberVm { PatientHistoryViewModel(repo) })
        },
        PortalDestination("patient_health", "Health tools", Icons.Filled.MonitorHeart) {
            PatientHealthScreen(vm = rememberVm { PatientHealthViewModel(repo) })
        },
        PortalDestination("patient_family", "Family", Icons.Filled.Groups) {
            PatientFamilyScreen(vm = rememberVm { PatientFamilyViewModel(repo) })
        },
        PortalDestination("patient_ai", "Ask AI", Icons.Filled.SmartToy) {
            PatientAiScreen(vm = rememberVm { PatientAiViewModel(repo) })
        },
        PortalDestination("patient_blood", "Need blood?", Icons.Filled.Bloodtype) {
            PatientNeedBloodScreen(vm = rememberVm { NeedBloodViewModel(repo) })
        },
        PortalDestination(PatientRoutes.PROFILE, "Profile", Icons.Filled.Person) {
            PatientProfileScreen(vm = rememberVm { PatientProfileViewModel(repo) })
        },
        PortalDestination("patient_help", "Help & FAQ", Icons.AutoMirrored.Filled.Help) {
            HelpFaqScreen()
        },
    )
}
