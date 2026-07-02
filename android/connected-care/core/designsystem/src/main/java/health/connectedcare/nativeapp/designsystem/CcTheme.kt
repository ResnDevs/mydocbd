package health.connectedcare.nativeapp.designsystem

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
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

// Dark variant of the brand palette — only used when the user opts into Dark
// (or System + device is dark). Light stays the default everywhere.
private val CcDarkColorScheme = darkColorScheme(
    primary = CcColor.Blue,
    onPrimary = CcColor.TextPrimary,
    secondary = CcColor.Mint,
    background = Color(0xFF121218),
    surface = Color(0xFF1E1E28),
    onBackground = Color(0xFFECECF2),
    onSurface = Color(0xFFECECF2),
    error = CcColor.ErrorRed,
)

@Composable
fun CcTheme(
    preference: ThemePreference = LocalThemePreference.current,
    content: @Composable () -> Unit,
) {
    val dark = when (preference) {
        ThemePreference.LIGHT -> false
        ThemePreference.DARK -> true
        ThemePreference.SYSTEM -> isSystemInDarkTheme()
    }
    MaterialTheme(
        colorScheme = if (dark) CcDarkColorScheme else CcLightColorScheme,
        typography = Typography(),
        content = content,
    )
}
