package health.connectedcare.nativeapp.auth

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import health.connectedcare.nativeapp.designsystem.CcColor

@Composable
fun LandingScreen(onLogin: () -> Unit, onRegister: () -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Text(text = "Connected Care", fontSize = 32.sp, fontWeight = FontWeight.Bold, color = CcColor.Primary)
        Button(onClick = onLogin, modifier = Modifier.fillMaxWidth().padding(top = 40.dp)) {
            Text("Log in")
        }
        OutlinedButton(onClick = onRegister, modifier = Modifier.fillMaxWidth().padding(top = 12.dp)) {
            Text("Create an account")
        }
    }
}
