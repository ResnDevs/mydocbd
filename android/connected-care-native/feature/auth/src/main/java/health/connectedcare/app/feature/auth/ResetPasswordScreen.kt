package health.connectedcare.app.feature.auth

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import health.connectedcare.app.designsystem.component.CcButton
import health.connectedcare.app.designsystem.component.CcCard
import health.connectedcare.app.designsystem.component.CcTextField
import health.connectedcare.app.designsystem.theme.CcSpacing
import health.connectedcare.app.designsystem.theme.LocalCcColors

@Composable
fun ResetPasswordScreen(
    onBackToLogin: () -> Unit,
    modifier: Modifier = Modifier,
    vm: ForgotViewModel = hiltViewModel(),
) {
    val s by vm.state.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    Column(
        modifier = modifier.fillMaxSize().padding(CcSpacing.xl),
        verticalArrangement = Arrangement.spacedBy(CcSpacing.md),
    ) {
        Text("Set a new password", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        CcCard {
            Column(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                CcTextField(s.token, vm::onToken, "Reset code / token")
                CcTextField(s.password, vm::onPassword, "New password", isPassword = true)
                CcButton("Reset password", { vm.submitReset() }, Modifier.fillMaxWidth(), enabled = !s.loading && !s.done)
                if (s.error != null) Text(s.error!!, color = cc.danger, style = MaterialTheme.typography.bodySmall)
                else if (s.info != null) Text(s.info!!, color = cc.muted, style = MaterialTheme.typography.bodySmall)
                if (s.loading) CircularProgressIndicator(modifier = Modifier.align(Alignment.CenterHorizontally))
            }
        }
        TextButton(onClick = onBackToLogin, modifier = Modifier.align(Alignment.CenterHorizontally)) {
            Text("Back to sign in")
        }
    }
}
