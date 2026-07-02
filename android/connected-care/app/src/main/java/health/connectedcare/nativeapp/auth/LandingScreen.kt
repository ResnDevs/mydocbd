package health.connectedcare.nativeapp.auth

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import health.connectedcare.nativeapp.designsystem.CcColor

@Composable
fun LandingScreen(
    onLogin: () -> Unit,
    onRegister: () -> Unit,
    onNeedBlood: () -> Unit = {},
    onDonorSearch: () -> Unit = {},
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Text(
            text = "Connected Care",
            fontSize = 32.sp,
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.primary,
        )
        Button(onClick = onLogin, modifier = Modifier.fillMaxWidth().padding(top = 40.dp)) {
            Text("Log in")
        }
        OutlinedButton(onClick = onRegister, modifier = Modifier.fillMaxWidth().padding(top = 12.dp)) {
            Text("Create an account")
        }

        // Public emergency blood support — no login needed (web parity).
        Spacer(Modifier.height(40.dp))
        Text(
            text = "EMERGENCY BLOOD SUPPORT",
            fontSize = 13.sp,
            fontWeight = FontWeight.SemiBold,
            color = CcColor.TextSecondary,
            modifier = Modifier.fillMaxWidth(),
        )
        Button(
            onClick = onNeedBlood,
            colors = ButtonDefaults.buttonColors(containerColor = CcColor.ErrorRed, contentColor = Color.White),
            modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
        ) {
            Text("Need blood? Knock us")
        }
        OutlinedButton(onClick = onDonorSearch, modifier = Modifier.fillMaxWidth().padding(top = 12.dp)) {
            Text("Emergency donor search")
        }
    }
}
