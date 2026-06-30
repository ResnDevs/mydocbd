package health.connectedcare.app

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.tooling.preview.Preview
import health.connectedcare.app.designsystem.component.CcButton
import health.connectedcare.app.designsystem.component.CcButtonVariant
import health.connectedcare.app.designsystem.component.CcCard
import health.connectedcare.app.designsystem.theme.CcSpacing
import health.connectedcare.app.designsystem.theme.CcTheme
import health.connectedcare.app.designsystem.theme.LocalCcColors

@Composable
fun SmokeScreen(
    modifier: Modifier = Modifier,
    sessionLabel: String,
    apiBaseUrl: String,
) {
    val cc = LocalCcColors.current
    Column(
        modifier = modifier.fillMaxSize().padding(CcSpacing.xl),
        verticalArrangement = Arrangement.spacedBy(CcSpacing.md),
    ) {
        Text("Connected Care", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        Text("Native Android · P0 foundation", style = MaterialTheme.typography.bodyMedium, color = cc.muted)
        CcCard {
            Text("Session: $sessionLabel", style = MaterialTheme.typography.bodyMedium)
            Text("API: $apiBaseUrl", style = MaterialTheme.typography.bodySmall, color = cc.muted)
        }
        CcButton(text = "Primary action", onClick = {})
        CcButton(text = "Soft action", onClick = {}, variant = CcButtonVariant.SOFT)
    }
}

@Preview(showBackground = true)
@Composable
private fun SmokeScreenPreview() {
    CcTheme {
        SmokeScreen(sessionLabel = "none", apiBaseUrl = "https://drchamber-api.vercel.app/api/v1/")
    }
}
