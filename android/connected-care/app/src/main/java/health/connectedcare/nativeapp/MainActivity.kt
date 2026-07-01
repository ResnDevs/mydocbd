package health.connectedcare.nativeapp

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import health.connectedcare.nativeapp.designsystem.CcTheme
import health.connectedcare.nativeapp.navigation.RootNavHost
import health.connectedcare.nativeapp.ui.PlaceholderScreen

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
