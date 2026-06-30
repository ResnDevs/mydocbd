package health.connectedcare.app

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import health.connectedcare.app.designsystem.theme.CcTheme
import health.connectedcare.app.designsystem.theme.Portal

/**
 * Session-gated root. P0 shows the smoke screen; P1 replaces this with role routing
 * (no session → PublicGraph; doctor/assistant/admin/org/backend/patient → portal shell).
 */
@Composable
fun RootNavHost() {
    val vm: SmokeViewModel = hiltViewModel()
    val session by vm.sessionState.collectAsStateWithLifecycle()
    val portal = when (session?.user?.role?.name) {
        "DOCTOR" -> Portal.DOCTOR
        "ASSISTANT" -> Portal.ASSISTANT
        "ADMIN" -> Portal.ADMIN
        "BACKEND_ADMIN" -> Portal.BACKEND
        "PATIENT" -> Portal.PATIENT
        "ORG_OWNER" -> Portal.ORG
        else -> Portal.PUBLIC
    }
    CcTheme(portal = portal) {
        SmokeScreen(
            modifier = Modifier,
            sessionLabel = session?.user?.role?.name ?: "none (logged out)",
            apiBaseUrl = vm.apiBaseUrl,
        )
    }
}
