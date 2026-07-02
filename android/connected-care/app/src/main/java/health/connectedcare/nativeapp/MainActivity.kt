package health.connectedcare.nativeapp

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import health.connectedcare.nativeapp.designsystem.CcTheme
import health.connectedcare.nativeapp.designsystem.LocalSetThemePreference
import health.connectedcare.nativeapp.designsystem.LocalThemePreference

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val container = AppContainer(applicationContext)
        setContent {
            var themePref by remember { mutableStateOf(container.themeController.current()) }
            CompositionLocalProvider(
                LocalThemePreference provides themePref,
                LocalSetThemePreference provides { pref ->
                    themePref = pref
                    container.themeController.save(pref)
                },
            ) {
                CcTheme {
                    AppNavHost(container)
                }
            }
        }
    }
}
