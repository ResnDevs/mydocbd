package health.connectedcare.nativeapp.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import health.connectedcare.nativeapp.designsystem.CcColor
import health.connectedcare.nativeapp.designsystem.CcStatTile

@Composable
fun PlaceholderScreen(route: String, onLogout: (() -> Unit)? = null) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Text(text = "$route section")
        CcStatTile(
            label = "Phase",
            value = "P1",
            tint = CcColor.Blue,
            modifier = Modifier.padding(top = 16.dp),
        )
        if (onLogout != null) {
            Button(onClick = onLogout, modifier = Modifier.padding(top = 24.dp)) {
                Text("Log out")
            }
        }
    }
}
