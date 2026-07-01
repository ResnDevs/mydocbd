package health.connectedcare.app.designsystem.component

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import health.connectedcare.app.designsystem.theme.LocalCcColors

private data class AvatarPalette(val bg: Color, val fg: Color)

@Composable
private fun paletteFor(seed: String): AvatarPalette {
    val cc = LocalCcColors.current
    val ramps = listOf(
        AvatarPalette(cc.blue, Color(0xFF0C447C)),
        AvatarPalette(cc.mint, Color(0xFF085041)),
        AvatarPalette(cc.pink, Color(0xFF72243E)),
        AvatarPalette(cc.orange, Color(0xFF712B13)),
        AvatarPalette(cc.yellow, Color(0xFF633806)),
    )
    val index = ((seed.sumOf { it.code } % ramps.size) + ramps.size) % ramps.size
    return ramps[index]
}

private fun initialsOf(name: String): String {
    val parts = name.trim().split(" ").filter { it.isNotBlank() }
    return when {
        parts.isEmpty() -> "?"
        parts.size == 1 -> parts[0].take(2).uppercase()
        else -> (parts.first().take(1) + parts.last().take(1)).uppercase()
    }
}

/**
 * Colored initials circle. The color is deterministic per [name] (hash of the string), so the
 * same person always renders the same color across screens.
 */
@Composable
fun CcAvatar(name: String, modifier: Modifier = Modifier, size: Dp = 36.dp) {
    val palette = paletteFor(name)
    Box(
        modifier = modifier.size(size).background(palette.bg, CircleShape),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            initialsOf(name),
            style = MaterialTheme.typography.labelMedium,
            color = palette.fg,
            fontWeight = FontWeight.SemiBold,
        )
    }
}
