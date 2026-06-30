package health.connectedcare.app.feature.site

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import health.connectedcare.app.designsystem.component.CcButton
import health.connectedcare.app.designsystem.component.CcButtonSize
import health.connectedcare.app.designsystem.component.CcButtonVariant
import health.connectedcare.app.designsystem.component.CcCard
import health.connectedcare.app.designsystem.theme.CcSpacing
import health.connectedcare.app.designsystem.theme.LocalCcColors

@Composable
fun LandingScreen(
    onSignIn: () -> Unit,
    onCreateAccount: () -> Unit,
    onBloodSupport: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val cc = LocalCcColors.current
    Column(
        modifier = modifier.fillMaxSize().padding(CcSpacing.xl),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Icon(Icons.Filled.FavoriteBorder, contentDescription = null, tint = cc.primary)
        Spacer(Modifier.height(CcSpacing.md))
        Text("Connected Care", style = MaterialTheme.typography.displaySmall, color = cc.heading)
        Text(
            "Doctors, clinics, patients and blood support — one connected platform.",
            style = MaterialTheme.typography.bodyMedium,
            color = cc.muted,
            textAlign = TextAlign.Center,
            modifier = Modifier.padding(top = CcSpacing.xs, bottom = CcSpacing.xl),
        )

        CcCard(modifier = Modifier.fillMaxWidth()) {
            Column(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                CcButton("Sign in", onSignIn, Modifier.fillMaxWidth(), size = CcButtonSize.LG)
                CcButton("Create patient account", onCreateAccount, Modifier.fillMaxWidth(), variant = CcButtonVariant.SOFT, size = CcButtonSize.LG)
                CcButton("Blood support", onBloodSupport, Modifier.fillMaxWidth(), variant = CcButtonVariant.GHOST, size = CcButtonSize.LG)
            }
        }

        Spacer(Modifier.height(CcSpacing.lg))
        Text(
            "Doctor, assistant, clinic admin and platform staff sign in here too.",
            style = MaterialTheme.typography.bodySmall,
            color = cc.muted,
            textAlign = TextAlign.Center,
        )
    }
}
