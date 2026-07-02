package health.connectedcare.nativeapp.auth

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import health.connectedcare.nativeapp.designsystem.CcColor
import health.connectedcare.nativeapp.network.AuthRepository
import health.connectedcare.nativeapp.network.AuthResult
import kotlinx.coroutines.launch

@Composable
fun ForgotPasswordScreen(authRepository: AuthRepository, onResetLinkGoTo: () -> Unit) {
    var contact by remember { mutableStateOf("") }
    var loading by remember { mutableStateOf(false) }
    var sent by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()

    Column(modifier = Modifier.fillMaxSize().padding(24.dp)) {
        Text("Forgot password", color = MaterialTheme.colorScheme.primary, fontSize = 28.sp, fontWeight = FontWeight.Bold)
        if (sent) {
            Text("If an account exists, reset instructions were sent.", modifier = Modifier.padding(top = 16.dp))
            Button(onClick = onResetLinkGoTo, modifier = Modifier.fillMaxWidth().padding(top = 20.dp)) {
                Text("I have a reset code")
            }
        } else {
            OutlinedTextField(
                value = contact,
                onValueChange = { contact = it },
                label = { Text("Phone or email") },
                modifier = Modifier.fillMaxWidth().padding(top = 16.dp),
            )
            Button(
                onClick = {
                    loading = true
                    error = null
                    scope.launch {
                        when (val result = authRepository.forgotPassword(contact)) {
                            is AuthResult.Success -> sent = true
                            is AuthResult.Error -> error = result.message
                            else -> error = "Unexpected response"
                        }
                        loading = false
                    }
                },
                enabled = !loading && contact.isNotBlank(),
                modifier = Modifier.fillMaxWidth().padding(top = 20.dp),
            ) { Text("Send reset instructions") }
        }
        if (loading) CircularProgressIndicator(modifier = Modifier.padding(top = 16.dp))
        error?.let { Text(it, color = CcColor.ErrorRed, modifier = Modifier.padding(top = 12.dp)) }
    }
}
