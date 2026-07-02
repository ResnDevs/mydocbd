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
fun ResetPasswordScreen(authRepository: AuthRepository, onResetComplete: () -> Unit) {
    var token by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var confirm by remember { mutableStateOf("") }
    var loading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()

    Column(modifier = Modifier.fillMaxSize().padding(24.dp)) {
        Text("Reset password", color = MaterialTheme.colorScheme.primary, fontSize = 28.sp, fontWeight = FontWeight.Bold)
        OutlinedTextField(value = token, onValueChange = { token = it }, label = { Text("Reset code") }, modifier = Modifier.fillMaxWidth().padding(top = 16.dp))
        OutlinedTextField(value = password, onValueChange = { password = it }, label = { Text("New password") }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
        OutlinedTextField(value = confirm, onValueChange = { confirm = it }, label = { Text("Confirm password") }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
        Button(
            onClick = {
                if (password != confirm) {
                    error = "Passwords do not match"
                    return@Button
                }
                loading = true
                error = null
                scope.launch {
                    when (val result = authRepository.resetPassword(token, password)) {
                        is AuthResult.Success -> onResetComplete()
                        is AuthResult.Error -> error = result.message
                        else -> error = "Unexpected response"
                    }
                    loading = false
                }
            },
            enabled = !loading && token.isNotBlank() && password.isNotBlank(),
            modifier = Modifier.fillMaxWidth().padding(top = 20.dp),
        ) { Text("Reset password") }
        if (loading) CircularProgressIndicator(modifier = Modifier.padding(top = 16.dp))
        error?.let { Text(it, color = CcColor.ErrorRed, modifier = Modifier.padding(top = 12.dp)) }
    }
}
