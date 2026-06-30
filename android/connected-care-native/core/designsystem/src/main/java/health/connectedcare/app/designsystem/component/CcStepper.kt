package health.connectedcare.app.designsystem.component

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.dp
import health.connectedcare.app.designsystem.theme.LocalCcColors
import health.connectedcare.app.designsystem.theme.LocalPortalAccent

/** Onboarding progress bars (filled up to [current] of [total]). Mirrors the web register stepper. */
@Composable
fun CcStepper(current: Int, total: Int, modifier: Modifier = Modifier) {
    val cc = LocalCcColors.current
    val accent = LocalPortalAccent.current
    Row(modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        repeat(total) { i ->
            Bar(filled = i < current, color = if (i < current) accent.primary else cc.surface)
        }
    }
}

@Composable
private fun RowScope.Bar(filled: Boolean, color: androidx.compose.ui.graphics.Color) {
    androidx.compose.foundation.layout.Box(
        Modifier
            .weight(1f)
            .height(4.dp)
            .clip(RoundedCornerShape(999.dp))
            .background(color),
    )
}
