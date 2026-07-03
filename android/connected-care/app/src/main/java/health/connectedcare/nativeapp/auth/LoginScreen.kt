package health.connectedcare.nativeapp.auth

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ListItem
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import android.app.Activity
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import health.connectedcare.nativeapp.designsystem.CcColor
import health.connectedcare.nativeapp.model.AccountOption
import health.connectedcare.nativeapp.network.AuthRepository
import health.connectedcare.nativeapp.network.AuthResult
import kotlinx.coroutines.launch

private enum class LoginMethod { PASSWORD, OTP }

@Composable
fun LoginScreen(authRepository: AuthRepository, onLoggedIn: () -> Unit, onForgotPassword: () -> Unit) {
    var contact by rememberSaveable { mutableStateOf("") }
    var password by rememberSaveable { mutableStateOf("") }
    var otp by rememberSaveable { mutableStateOf("") }
    var method by rememberSaveable { mutableStateOf(LoginMethod.PASSWORD) }
    var otpSent by rememberSaveable { mutableStateOf(false) }
    var loading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var accountOptions by remember { mutableStateOf<List<AccountOption>?>(null) }
    // PNV (carrier-verified phone sign-in): token kept for account-picker retry;
    // fallback flips the Code tab to the legacy SMS OTP flow.
    var lastPnvToken by remember { mutableStateOf<String?>(null) }
    var pnvFallback by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val activity = LocalContext.current as? Activity

    val requires2faMessage = "This account uses two-factor login, which isn't supported in this app version yet. Please use the web app."

    fun submitPassword(userId: String? = null) {
        loading = true
        error = null
        scope.launch {
            when (val result = authRepository.loginWithPassword(contact, password, userId)) {
                is AuthResult.Success -> onLoggedIn()
                is AuthResult.MultipleAccounts -> accountOptions = result.accounts
                is AuthResult.Requires2fa -> error = requires2faMessage
                is AuthResult.Error -> error = result.message
            }
            loading = false
        }
    }

    fun sendOtp() {
        loading = true
        error = null
        scope.launch {
            when (val result = authRepository.sendOtp(contact)) {
                is AuthResult.Success -> otpSent = true
                is AuthResult.Error -> error = result.message
                else -> error = "Unexpected response"
            }
            loading = false
        }
    }

    fun verifyOtp(userId: String? = null) {
        loading = true
        error = null
        scope.launch {
            when (val result = authRepository.verifyOtp(contact, otp, userId)) {
                is AuthResult.Success -> onLoggedIn()
                is AuthResult.MultipleAccounts -> accountOptions = result.accounts
                is AuthResult.Requires2fa -> error = requires2faMessage
                is AuthResult.Error -> error = result.message
            }
            loading = false
        }
    }

    /** Exchange a PNV token for a session (fresh verify, or picker retry with [userId]). */
    suspend fun exchangePnvToken(token: String, userId: String? = null) {
        when (val result = authRepository.pnvLogin(token, userId)) {
            is AuthResult.Success -> onLoggedIn()
            is AuthResult.MultipleAccounts -> accountOptions = result.accounts
            is AuthResult.Requires2fa -> error = requires2faMessage
            is AuthResult.Error -> error = result.message
        }
    }

    /** Carrier-verified sign-in: PNV first, SMS OTP as fallback. */
    fun pnvSignIn() {
        val act = activity ?: run { pnvFallback = true; return }
        loading = true
        error = null
        scope.launch {
            // Server decides the primary path; dev/CI may hand out a test-session token.
            val status = (authRepository.pnvStatus() as? AuthResult.Success)?.data
            if (status == null || !status.enabled) {
                pnvFallback = true
                loading = false
                return@launch
            }
            val testToken = if (status.useTestSession && status.testSessionAvailable) {
                (authRepository.pnvTestSession() as? AuthResult.Success)?.data?.testSessionToken
            } else null
            PnvClient.getVerifiedToken(act, testToken).fold(
                onSuccess = { token ->
                    lastPnvToken = token
                    exchangePnvToken(token)
                },
                onFailure = { e ->
                    error = "Phone verification unavailable (${e.message ?: "unsupported"}). Try the SMS code instead."
                    pnvFallback = true
                },
            )
            loading = false
        }
    }

    accountOptions?.let { options ->
        AlertDialog(
            onDismissRequest = { accountOptions = null },
            title = { Text("Choose an account") },
            text = {
                LazyColumn {
                    items(options) { account ->
                        ListItem(
                            headlineContent = { Text(account.label) },
                            supportingContent = { Text(account.role) },
                            modifier = Modifier.padding(vertical = 4.dp),
                        )
                        TextButton(onClick = {
                            val selected = account.userId
                            accountOptions = null
                            when {
                                method == LoginMethod.PASSWORD -> submitPassword(selected)
                                lastPnvToken != null -> scope.launch {
                                    loading = true
                                    exchangePnvToken(lastPnvToken!!, selected)
                                    loading = false
                                }
                                else -> verifyOtp(selected)
                            }
                        }) { Text("Continue as ${account.label}") }
                    }
                }
            },
            confirmButton = {},
        )
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(24.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Text("Log in", color = MaterialTheme.colorScheme.primary, fontSize = 28.sp, fontWeight = FontWeight.Bold)
        OutlinedTextField(
            value = contact,
            onValueChange = { contact = it; otpSent = false },
            label = { Text("Phone or email") },
            modifier = Modifier.fillMaxWidth().padding(top = 16.dp),
        )

        SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth().padding(top = 12.dp)) {
            SegmentedButton(
                selected = method == LoginMethod.PASSWORD,
                onClick = { method = LoginMethod.PASSWORD },
                shape = SegmentedButtonDefaults.itemShape(index = 0, count = 2),
            ) { Text("Password") }
            SegmentedButton(
                selected = method == LoginMethod.OTP,
                onClick = { method = LoginMethod.OTP },
                shape = SegmentedButtonDefaults.itemShape(index = 1, count = 2),
            ) { Text("Code (patients)") }
        }

        if (method == LoginMethod.PASSWORD) {
            var showPassword by rememberSaveable { mutableStateOf(false) }
            OutlinedTextField(
                value = password,
                onValueChange = { password = it },
                label = { Text("Password") },
                visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                trailingIcon = {
                    TextButton(onClick = { showPassword = !showPassword }) { Text(if (showPassword) "Hide" else "Show") }
                },
                modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
            )
            TextButton(onClick = onForgotPassword, modifier = Modifier.padding(top = 4.dp)) {
                Text("Forgot password?")
            }
            Button(
                onClick = { submitPassword() },
                enabled = !loading && contact.isNotBlank() && password.isNotBlank(),
                modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
            ) { Text("Log in") }
        } else {
            if (!pnvFallback) {
                // Primary: carrier-verified sign-in via Firebase PNV (no code typing).
                Button(
                    onClick = { pnvSignIn() },
                    enabled = !loading,
                    modifier = Modifier.fillMaxWidth().padding(top = 20.dp),
                ) { Text("Verify my number & sign in") }
                TextButton(
                    onClick = { pnvFallback = true },
                    modifier = Modifier.padding(top = 4.dp),
                ) { Text("Use SMS code instead") }
            } else if (!otpSent) {
                Button(
                    onClick = { sendOtp() },
                    enabled = !loading && contact.isNotBlank(),
                    modifier = Modifier.fillMaxWidth().padding(top = 20.dp),
                ) { Text("Send code") }
            } else {
                OutlinedTextField(
                    value = otp,
                    onValueChange = { otp = it },
                    label = { Text("6-digit code") },
                    modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                )
                Button(
                    onClick = { verifyOtp() },
                    enabled = !loading && otp.length == 6,
                    modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                ) { Text("Verify") }
            }
            Text(
                "Phone sign-in uses carrier verification. If it can't verify on this " +
                    "device or no SMS arrives, use your password above.",
                color = CcColor.TextSecondary,
                fontSize = 12.sp,
                modifier = Modifier.padding(top = 8.dp),
            )
        }

        if (loading) {
            CircularProgressIndicator(modifier = Modifier.padding(top = 16.dp))
        }
        error?.let { Text(it, color = CcColor.ErrorRed, modifier = Modifier.padding(top = 12.dp)) }
    }
}
