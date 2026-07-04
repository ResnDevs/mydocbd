package health.connectedcare.nativeapp

import android.graphics.Color as AndroidColor
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.core.view.WindowCompat
import health.connectedcare.nativeapp.designsystem.CcTheme
import health.connectedcare.nativeapp.designsystem.LocalSetThemePreference
import health.connectedcare.nativeapp.designsystem.LocalThemePreference

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Force LIGHT system bars regardless of the OS dark-mode setting — the
        // app is light-only. `SystemBarStyle.light` keeps a light scrim with
        // dark icons; without this, edge-to-edge follows the system and renders
        // dark bars on phones in dark mode.
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.light(AndroidColor.TRANSPARENT, AndroidColor.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.light(AndroidColor.TRANSPARENT, AndroidColor.TRANSPARENT),
        )
        // Dark icons on our light background.
        WindowCompat.getInsetsController(window, window.decorView).isAppearanceLightStatusBars = true
        WindowCompat.getInsetsController(window, window.decorView).isAppearanceLightNavigationBars = true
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
