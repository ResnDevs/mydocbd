package health.connectedcare.app.feature.auth

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import android.app.Activity
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import health.connectedcare.app.auth.FirebasePnv
import kotlinx.coroutines.launch
import health.connectedcare.app.designsystem.component.CcBrandHeader
import health.connectedcare.app.designsystem.component.CcButton
import health.connectedcare.app.designsystem.component.CcButtonVariant
import health.connectedcare.app.designsystem.component.CcCard
import health.connectedcare.app.designsystem.component.CcTextField
import health.connectedcare.app.designsystem.theme.CcSpacing
import health.connectedcare.app.designsystem.theme.LocalCcColors

@Composable
fun LoginScreen(
    onNavigateRegister: () -> Unit,
    onNavigateForgot: () -> Unit,
    onBloodSupport: () -> Unit,
    modifier: Modifier = Modifier,
    vm: LoginViewModel = hiltViewModel(),
) {
    val s by vm.state.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    val activity = LocalContext.current as? Activity
    val scope = rememberCoroutineScope()
    val onCarrier: () -> Unit = {
        activity?.let { act -> scope.launch { vm.pnvLogin(FirebasePnv.verifiedToken(act)) } }
    }

    Column(
        modifier = modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(CcSpacing.xl),
        verticalArrangement = Arrangement.spacedBy(CcSpacing.md),
    ) {
        CcBrandHeader()
        Text("Welcome back", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        Text("Sign in to Connected Care", style = MaterialTheme.typography.bodyMedium, color = cc.muted)

        CcCard {
            Column(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                when (s.step) {
                    LoginStep.CREDENTIALS -> Credentials(s, vm, onNavigateForgot, onCarrier)
                    LoginStep.OTP_SENT -> OtpEntry(s, vm, "Verify code") { vm.verifyOtp() }
                    LoginStep.TWO_FACTOR -> OtpEntry(s, vm, "Verify 2FA") { vm.submitTwoFactor() }
                    LoginStep.PICK_ACCOUNT -> AccountPicker(s, vm)
                }

                if (s.error != null) {
                    Text(s.error!!, color = cc.danger, style = MaterialTheme.typography.bodySmall)
                } else if (s.info != null) {
                    Text(s.info!!, color = cc.muted, style = MaterialTheme.typography.bodySmall)
                }
                if (s.loading) {
                    CircularProgressIndicator(modifier = Modifier.align(Alignment.CenterHorizontally).padding(top = 4.dp))
                }
            }
        }

        TextButton(onClick = onNavigateRegister, modifier = Modifier.align(Alignment.CenterHorizontally)) {
            Text("New here? Create an account")
        }

        Text("EMERGENCY BLOOD SUPPORT", style = MaterialTheme.typography.labelSmall, color = cc.muted)
        CcButton("Need blood? Knock us", onBloodSupport, Modifier.fillMaxWidth(), variant = CcButtonVariant.DANGER)
        CcButton("Emergency donor search", onBloodSupport, Modifier.fillMaxWidth(), variant = CcButtonVariant.GHOST)
        CcButton("Blood support overview", onBloodSupport, Modifier.fillMaxWidth(), variant = CcButtonVariant.GHOST)
    }
}

@Composable
private fun Credentials(s: LoginUiState, vm: LoginViewModel, onNavigateForgot: () -> Unit, onCarrier: () -> Unit) {
    CcTextField(
        value = s.contact,
        onValueChange = vm::onContact,
        label = "Mobile or email",
        keyboardType = KeyboardType.Email,
    )
    if (s.mode == LoginMode.PASSWORD) {
        CcTextField(
            value = s.password,
            onValueChange = vm::onPassword,
            label = "Password",
            isPassword = true,
        )
        CcButton(
            text = "Sign in",
            onClick = { vm.submitPassword() },
            modifier = Modifier.fillMaxWidth(),
            enabled = !s.loading,
        )
        CcButton(
            text = "Sign in with SMS code",
            onClick = { vm.setMode(LoginMode.OTP) },
            modifier = Modifier.fillMaxWidth(),
            variant = CcButtonVariant.GHOST,
            enabled = !s.loading,
        )
        if (s.pnvEnabled) {
            CcButton(
                text = "Sign in with carrier",
                onClick = onCarrier,
                modifier = Modifier.fillMaxWidth(),
                variant = CcButtonVariant.SOFT,
                enabled = !s.loading,
            )
        }
        TextButton(onClick = onNavigateForgot) { Text("Forgot password?") }
    } else {
        CcButton(
            text = "Send code",
            onClick = { vm.sendOtp() },
            modifier = Modifier.fillMaxWidth(),
            enabled = !s.loading,
        )
        CcButton(
            text = "Use password instead",
            onClick = { vm.setMode(LoginMode.PASSWORD) },
            modifier = Modifier.fillMaxWidth(),
            variant = CcButtonVariant.GHOST,
            enabled = !s.loading,
        )
    }
}

@Composable
private fun OtpEntry(s: LoginUiState, vm: LoginViewModel, cta: String, onSubmit: () -> Unit) {
    CcTextField(
        value = s.code,
        onValueChange = vm::onCode,
        label = "6-digit code",
        keyboardType = KeyboardType.NumberPassword,
    )
    CcButton(
        text = cta,
        onClick = onSubmit,
        modifier = Modifier.fillMaxWidth(),
        enabled = !s.loading && s.code.length == 6,
    )
}

@Composable
private fun AccountPicker(s: LoginUiState, vm: LoginViewModel) {
    Text("Choose an account", style = MaterialTheme.typography.titleMedium)
    s.accounts.forEach { account ->
        CcButton(
            text = account.label ?: "${account.role.name} · ${account.organizationName ?: account.name ?: ""}",
            onClick = { vm.pickAccount(account) },
            modifier = Modifier.fillMaxWidth(),
            variant = CcButtonVariant.SOFT,
            enabled = !s.loading,
        )
    }
}
