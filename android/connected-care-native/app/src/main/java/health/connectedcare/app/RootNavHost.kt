package health.connectedcare.app

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import health.connectedcare.app.designsystem.theme.CcTheme
import health.connectedcare.app.designsystem.theme.Portal
import health.connectedcare.app.feature.auth.ForgotPasswordScreen
import health.connectedcare.app.feature.auth.LoginScreen
import health.connectedcare.app.feature.auth.RegisterScreen
import health.connectedcare.app.feature.auth.ResetPasswordScreen
import health.connectedcare.app.feature.admin.AdminShell
import health.connectedcare.app.feature.assistant.AssistantShell
import health.connectedcare.app.feature.backend.BackendShell
import health.connectedcare.app.feature.blood.BloodShell
import health.connectedcare.app.feature.doctor.DoctorShell
import health.connectedcare.app.feature.org.OrgShell
import health.connectedcare.app.feature.patient.PatientShell
import health.connectedcare.app.feature.site.LandingScreen
import health.connectedcare.app.model.UserRole

private object Routes {
    const val LANDING = "landing"
    const val LOGIN = "login"
    const val REGISTER = "register"
    const val FORGOT = "forgot"
    const val RESET = "reset"
    const val BLOOD = "blood"
}

private fun portalForRole(role: UserRole?): Portal = when (role) {
    UserRole.DOCTOR -> Portal.DOCTOR
    UserRole.ASSISTANT -> Portal.ASSISTANT
    UserRole.ADMIN -> Portal.ADMIN
    UserRole.ORG_OWNER -> Portal.ORG
    UserRole.BACKEND_ADMIN -> Portal.BACKEND
    UserRole.PATIENT -> Portal.PATIENT
    null -> Portal.PUBLIC
}

@Composable
fun RootNavHost() {
    val vm: RootViewModel = hiltViewModel()
    val session by vm.session.collectAsStateWithLifecycle()
    val portal = portalForRole(session?.user?.role)

    CcTheme(portal = portal) {
        val current = session
        when {
            current == null -> UnauthNavHost()
            current.user.role == UserRole.PATIENT -> PatientShell(onLogout = vm::logout)
            current.user.role == UserRole.DOCTOR -> DoctorShell(onLogout = vm::logout)
            current.user.role == UserRole.ASSISTANT -> AssistantShell(onLogout = vm::logout)
            current.user.role == UserRole.ADMIN -> AdminShell(onLogout = vm::logout)
            current.user.role == UserRole.ORG_OWNER -> OrgShell(onLogout = vm::logout)
            current.user.role == UserRole.BACKEND_ADMIN -> BackendShell(onLogout = vm::logout)
            else -> PortalPlaceholderScreen(
                role = current.user.role,
                name = current.user.name,
                onLogout = vm::logout,
            )
        }
    }
}

@Composable
private fun UnauthNavHost() {
    val nav = rememberNavController()
    NavHost(navController = nav, startDestination = Routes.LANDING) {
        composable(Routes.LANDING) {
            LandingScreen(
                onSignIn = { nav.navigate(Routes.LOGIN) },
                onCreateAccount = { nav.navigate(Routes.REGISTER) },
                onBloodSupport = { nav.navigate(Routes.BLOOD) },
            )
        }
        composable(Routes.LOGIN) {
            LoginScreen(
                onNavigateRegister = { nav.navigate(Routes.REGISTER) },
                onNavigateForgot = { nav.navigate(Routes.FORGOT) },
                onBloodSupport = { nav.navigate(Routes.BLOOD) },
            )
        }
        composable(Routes.REGISTER) {
            RegisterScreen(
                onBackToLogin = { nav.navigate(Routes.LOGIN) },
                onBloodSupport = { nav.navigate(Routes.BLOOD) },
            )
        }
        composable(Routes.FORGOT) {
            ForgotPasswordScreen(
                onBackToLogin = { nav.popBackStack(Routes.LOGIN, inclusive = false) },
                onHasToken = { nav.navigate(Routes.RESET) },
            )
        }
        composable(Routes.RESET) {
            ResetPasswordScreen(onBackToLogin = { nav.popBackStack(Routes.LOGIN, inclusive = false) })
        }
        composable(Routes.BLOOD) {
            BloodShell(onExit = { nav.popBackStack(Routes.LANDING, inclusive = false) })
        }
    }
}
