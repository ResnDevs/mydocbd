package health.connectedcare.native

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import health.connectedcare.native.designsystem.CcTheme
import health.connectedcare.native.navigation.RootNavHost
import health.connectedcare.native.ui.PlaceholderScreen

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            CcTheme {
                RootNavHost { route -> PlaceholderScreen(route = route) }
            }
        }
    }
}
