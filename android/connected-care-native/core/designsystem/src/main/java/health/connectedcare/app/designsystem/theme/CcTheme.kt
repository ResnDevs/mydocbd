package health.connectedcare.app.designsystem.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider

/**
 * App theme. [portal] selects the accent (per-portal primary); [dark] follows the system by default.
 * Exposes brand tokens via [LocalCcColors] and the accent via [LocalPortalAccent].
 */
@Composable
fun CcTheme(
    portal: Portal = Portal.PUBLIC,
    dark: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    val cc = if (dark) CcDark else CcLight
    val accent = accentFor(portal)
    val scheme = if (dark) {
        darkColorScheme(
            primary = accent.primary,
            onPrimary = Color_White,
            background = cc.bg,
            onBackground = cc.text,
            surface = cc.surface,
            onSurface = cc.text,
            error = cc.danger,
            outline = cc.border,
        )
    } else {
        lightColorScheme(
            primary = accent.primary,
            onPrimary = Color_White,
            background = cc.bg,
            onBackground = cc.text,
            surface = cc.bg,
            onSurface = cc.text,
            error = cc.danger,
            outline = cc.border,
        )
    }
    CompositionLocalProvider(
        LocalCcColors provides cc,
        LocalPortalAccent provides accent,
    ) {
        MaterialTheme(
            colorScheme = scheme,
            typography = CcTypography,
            content = content,
        )
    }
}

private val Color_White = androidx.compose.ui.graphics.Color.White
