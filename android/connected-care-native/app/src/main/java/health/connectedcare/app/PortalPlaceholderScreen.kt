package health.connectedcare.app

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import health.connectedcare.app.designsystem.component.CcButton
import health.connectedcare.app.designsystem.component.CcButtonVariant
import health.connectedcare.app.designsystem.component.CcCard
import health.connectedcare.app.designsystem.theme.CcSpacing
import health.connectedcare.app.designsystem.theme.LocalCcColors
import health.connectedcare.app.model.UserRole

/** Temporary post-login home until the portal shells land in P2–P7. Themed with the role accent. */
@Composable
fun PortalPlaceholderScreen(
    role: UserRole,
    name: String?,
    onLogout: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val cc = LocalCcColors.current
    val portalName = when (role) {
        UserRole.DOCTOR -> "Doctor portal"
        UserRole.ASSISTANT -> "Assistant desk"
        UserRole.ADMIN -> "Clinic admin"
        UserRole.ORG_OWNER -> "Organization"
        UserRole.BACKEND_ADMIN -> "Platform backend"
        UserRole.PATIENT -> "Patient portal"
    }
    Column(
        modifier = modifier.fillMaxSize().padding(CcSpacing.xl),
        verticalArrangement = Arrangement.spacedBy(CcSpacing.md),
    ) {
        Text(portalName, style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        Text("Signed in${if (name != null) " as $name" else ""}.", style = MaterialTheme.typography.bodyMedium, color = cc.muted)
        CcCard {
            Text(
                "You're authenticated against the live backend. This portal's screens arrive in the next build phase.",
                style = MaterialTheme.typography.bodyMedium,
                color = cc.text,
            )
        }
        CcButton("Sign out", onLogout, Modifier.fillMaxWidth(), variant = CcButtonVariant.GHOST)
    }
}
