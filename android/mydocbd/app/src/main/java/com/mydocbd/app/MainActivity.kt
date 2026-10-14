package com.mydocbd.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import com.mydocbd.data.AppContainer
import com.mydocbd.data.SessionState
import com.mydocbd.data.ThemeChoice
import com.mydocbd.designsystem.MdTheme
import com.mydocbd.designsystem.MdThemeMode
import com.mydocbd.feature.auth.LoginScreen
import com.mydocbd.model.Portals
import com.mydocbd.navigation.PortalChrome
import com.mydocbd.navigation.PortalShell
import com.mydocbd.ui.MdOfflineBar
import com.mydocbd.ui.rememberIsOnline
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val container = (application as MyDocBdApp).container
        setContent { Root(container) }
    }
}

/**
 * Chooses the portal from the signed-in role and themes the whole app with that
 * portal's accent, so the shell, the chrome and every screen agree.
 */
@Composable
private fun Root(container: AppContainer) {
    val state by container.sessionManager.state.collectAsState()
    val scope = rememberCoroutineScope()

    LaunchedEffect(Unit) { container.sessionManager.restore() }

    val portal = (state as? SessionState.SignedIn)?.let { Portals.forRole(it.user.role) } ?: Portals.DOCTOR

    // The web offers an explicit light/dark switch, so the app does too rather
    // than only following the system. The choice is remembered across launches.
    var themeChoice by remember { mutableStateOf(container.theme.choice) }
    val mode = when (themeChoice) {
        ThemeChoice.LIGHT -> MdThemeMode.LIGHT
        ThemeChoice.DARK -> MdThemeMode.DARK
        ThemeChoice.SYSTEM -> MdThemeMode.SYSTEM
    }

    MdTheme(portal = portal, mode = mode) {
        // The status bar inset is applied here, once, so the bar and the screen
        // below it cannot both reserve the same strip and leave a gap.
        Column(Modifier.fillMaxSize().statusBarsPadding()) {
            // Above everything, including the login screen — which is precisely
            // where someone needs to know the problem is their signal and not
            // their password.
            if (!rememberIsOnline()) MdOfflineBar()
            when (val s = state) {
            SessionState.Loading -> Box(Modifier.fillMaxSize(), Alignment.Center) {
                CircularProgressIndicator(color = MaterialTheme.colorScheme.primary)
            }
            SessionState.SignedOut -> LoginScreen(
                session = container.sessionManager,
                themeChoice = themeChoice,
                onThemeChange = { container.theme.choice = it; themeChoice = it },
            )
            is SessionState.SignedIn -> {
                PortalShell(
                    destinations = destinationsFor(portal, container),
                    chrome = PortalChrome(
                        portal = portal,
                        portalLabel = Portals.label(portal),
                        userName = s.user.name,
                        userRole = s.user.organizationName ?: Portals.label(portal),
                    ),
                    onLogout = { scope.launch { container.sessionManager.logout() } },
                )
            }
            }
        }
    }
}
