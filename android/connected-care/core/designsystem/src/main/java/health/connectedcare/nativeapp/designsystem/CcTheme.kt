package health.connectedcare.nativeapp.designsystem

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val CcLightColorScheme = lightColorScheme(
    primary = CcColor.Primary,
    onPrimary = Color.White,
    secondary = CcColor.Blue,
    background = CcColor.Background,
    surface = CcColor.Surface,
    onBackground = CcColor.TextPrimary,
    onSurface = CcColor.TextPrimary,
    error = CcColor.ErrorRed,
)

/**
 * Force-light theme. Per user decision the app is light-only — never dark,
 * never follows the system. [preference] is accepted for source compatibility
 * but ignored; the OS force-dark is also blocked in the manifest theme.
 */
@Composable
fun CcTheme(
    preference: ThemePreference = ThemePreference.LIGHT,
    content: @Composable () -> Unit,
) {
    MaterialTheme(
        colorScheme = CcLightColorScheme,
        typography = Typography(),
        content = content,
    )
}
