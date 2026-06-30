package health.connectedcare.app.designsystem.theme

import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

enum class Portal { DOCTOR, ASSISTANT, ADMIN, BACKEND, PATIENT, ORG, PUBLIC }

data class PortalAccent(
    val primary: Color,
    val primaryDark: Color,
    val tintPrimary: Color,
)

fun accentFor(portal: Portal): PortalAccent = when (portal) {
    Portal.DOCTOR -> PortalAccent(Color(0xFF2563A8), Color(0xFF14213D), Color(0xFFE7F0FD))
    Portal.ASSISTANT -> PortalAccent(Color(0xFF1F7A63), Color(0xFF0E2A23), Color(0xFFE1F2EC))
    Portal.ADMIN -> PortalAccent(Color(0xFF97701A), Color(0xFF2A2310), Color(0xFFFAF2D9))
    Portal.BACKEND -> PortalAccent(Color(0xFF5B3FB5), Color(0xFF1C1340), Color(0xFFECE6FA))
    Portal.PATIENT -> PortalAccent(Color(0xFFB23A66), Color(0xFF2C1320), Color(0xFFFAE9F0))
    Portal.ORG -> PortalAccent(Color(0xFF2563A8), Color(0xFF14213D), Color(0xFFE7F0FD))
    Portal.PUBLIC -> PortalAccent(Color(0xFF252B60), Color(0xFF13122A), Color(0xFFE7EAF6))
}

val LocalPortalAccent = staticCompositionLocalOf { accentFor(Portal.PUBLIC) }
val LocalCcColors = staticCompositionLocalOf { CcLight }
