package health.connectedcare.app.designsystem.theme

import androidx.compose.ui.graphics.Color

/** Brand color tokens from frontend/packages/ui/src/theme/tokens.css (light + dark). */
data class CcColors(
    val primary: Color,
    val primaryDark: Color,
    val heading: Color,
    val text: Color,
    val muted: Color,
    val bg: Color,
    val bgSoft: Color,
    val surface: Color,
    val border: Color,
    val success: Color,
    val danger: Color,
    val orange: Color,
    val mint: Color,
    val blue: Color,
    val pink: Color,
    val yellow: Color,
    val cta: Color,
)

val CcLight = CcColors(
    primary = Color(0xFF252B60),
    primaryDark = Color(0xFF13122A),
    heading = Color(0xFF20275A),
    text = Color(0xFF4F5177),
    muted = Color(0xFF7E85A2),
    bg = Color(0xFFFFFFFF),
    bgSoft = Color(0xFFF5F7FA),
    surface = Color(0xFFEEF1F5),
    border = Color(0xFFDCE3EA),
    success = Color(0xFF22C55E),
    danger = Color(0xFFEF4444),
    orange = Color(0xFFFF7A3D),
    mint = Color(0xFFA6CCC1),
    blue = Color(0xFF8CB9F3),
    pink = Color(0xFFE6C3CC),
    yellow = Color(0xFFEDD768),
    cta = Color(0xFFF3C4D5),
)

val CcDark = CcColors(
    primary = Color(0xFF9BB4F0),
    primaryDark = Color(0xFF0F1117),
    heading = Color(0xFFE8ECF4),
    text = Color(0xFFC5CBE0),
    muted = Color(0xFF8B93B0),
    bg = Color(0xFF141820),
    bgSoft = Color(0xFF1A2030),
    surface = Color(0xFF222A3C),
    border = Color(0xFF2E3850),
    success = Color(0xFF4ADE80),
    danger = Color(0xFFF87171),
    orange = Color(0xFFFB923C),
    mint = Color(0xFFA6CCC1),
    blue = Color(0xFF8CB9F3),
    pink = Color(0xFFE6C3CC),
    yellow = Color(0xFFEDD768),
    cta = Color(0xFFF3C4D5),
)
