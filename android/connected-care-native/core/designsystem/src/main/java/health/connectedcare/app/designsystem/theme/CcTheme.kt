package health.connectedcare.app.designsystem.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.Color

/**
 * App theme. [portal] selects the accent (per-portal primary). Light theme only, always —
 * the app does not follow the system dark-mode setting.
 * Exposes brand tokens via [LocalCcColors] and the accent via [LocalPortalAccent].
 */
@Composable
fun CcTheme(
    portal: Portal = Portal.PUBLIC,
    content: @Composable () -> Unit,
) {
    val cc = CcLight
    val accent = accentFor(portal)
    val scheme = lightColorScheme(
        primary = accent.primary,
        onPrimary = Color.White,
        background = cc.bg,
        onBackground = cc.text,
        surface = cc.bg,
        onSurface = cc.text,
        error = cc.danger,
        outline = cc.border,
    )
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
