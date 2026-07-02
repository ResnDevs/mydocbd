package health.connectedcare.nativeapp.auth

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import health.connectedcare.nativeapp.network.AuthRepository

@Composable
fun AuthNavHost(authRepository: AuthRepository) {
    val navController = rememberNavController()
    Box(Modifier.fillMaxSize().systemBarsPadding()) {
    NavHost(navController = navController, startDestination = AuthRoutes.LANDING) {
        composable(AuthRoutes.LANDING) {
            LandingScreen(
                onLogin = { navController.navigate(AuthRoutes.LOGIN) },
                onRegister = { navController.navigate(AuthRoutes.REGISTER) },
                onNeedBlood = { navController.navigate(AuthRoutes.BLOOD_REQUEST) },
                onDonorSearch = { navController.navigate(AuthRoutes.BLOOD_SEARCH) },
            )
        }
        composable(AuthRoutes.BLOOD_SEARCH) {
            PublicBloodScreen(onBack = { navController.popBackStack() })
        }
        composable(AuthRoutes.BLOOD_REQUEST) {
            PublicBloodScreen(onBack = { navController.popBackStack() }, startOnRequest = true)
        }
        composable(AuthRoutes.LOGIN) {
            LoginScreen(
                authRepository = authRepository,
                onLoggedIn = { /* SessionManager state flip drives AppNavHost */ },
                onForgotPassword = { navController.navigate(AuthRoutes.FORGOT_PASSWORD) },
            )
        }
        composable(AuthRoutes.REGISTER) {
            RegisterScreen(
                authRepository = authRepository,
                onRegistered = { /* SessionManager state flip drives AppNavHost */ },
            )
        }
        composable(AuthRoutes.FORGOT_PASSWORD) {
            ForgotPasswordScreen(
                authRepository = authRepository,
                onResetLinkGoTo = { navController.navigate(AuthRoutes.RESET_PASSWORD) },
            )
        }
        composable(AuthRoutes.RESET_PASSWORD) {
            ResetPasswordScreen(
                authRepository = authRepository,
                onResetComplete = {
                    navController.navigate(AuthRoutes.LOGIN) { popUpTo(AuthRoutes.LANDING) }
                },
            )
        }
    }
    }
}
