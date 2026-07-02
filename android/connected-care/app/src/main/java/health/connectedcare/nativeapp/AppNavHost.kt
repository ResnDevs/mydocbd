package health.connectedcare.nativeapp

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import health.connectedcare.nativeapp.auth.AuthNavHost
import health.connectedcare.nativeapp.navigation.Routes
import health.connectedcare.nativeapp.navigation.RootNavHost
import health.connectedcare.nativeapp.network.SessionState
import health.connectedcare.nativeapp.ui.PlaceholderScreen

@Composable
fun AppNavHost(container: AppContainer) {
    val state by container.sessionManager.state.collectAsState()

    LaunchedEffect(Unit) {
        container.sessionManager.restore()
    }

    when (state) {
        is SessionState.Unknown -> Box(Modifier.fillMaxSize()) {
            CircularProgressIndicator(modifier = Modifier.align(Alignment.Center))
        }
        is SessionState.Unauthenticated -> AuthNavHost(container.authRepository)
        is SessionState.Authenticated -> RootNavHost { route ->
            PlaceholderScreen(
                route = route,
                onLogout = if (route == Routes.SETTINGS) {
                    { container.authRepository.logout() }
                } else {
                    null
                },
            )
        }
    }
}
