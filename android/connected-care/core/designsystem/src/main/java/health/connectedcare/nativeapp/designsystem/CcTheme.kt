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

@Composable
fun CcTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = CcLightColorScheme,
        typography = Typography(),
        content = content,
    )
}
