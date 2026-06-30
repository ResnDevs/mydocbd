package health.connectedcare.app.designsystem.component

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import health.connectedcare.app.designsystem.theme.CcSpacing
import health.connectedcare.app.designsystem.theme.LocalCcColors

/**
 * Lightweight bar chart for small label/value series (e.g. a week of buckets).
 * Pure Compose layout (no Canvas) — bar height is proportional within a fixed-height
 * track so labels stay aligned across columns regardless of value.
 */
@Composable
fun CcBarChart(
    data: List<Pair<String, Int>>,
    barColor: Color,
    modifier: Modifier = Modifier,
    barAreaHeight: Dp = 100.dp,
) {
    val cc = LocalCcColors.current
    val max = (data.maxOfOrNull { it.second } ?: 0).coerceAtLeast(1)
    Row(modifier = modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(CcSpacing.xs)) {
        data.forEach { (label, value) ->
            Column(modifier = Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                Box(modifier = Modifier.fillMaxWidth().height(barAreaHeight), contentAlignment = Alignment.BottomCenter) {
                    val ratio = value.toFloat() / max.toFloat()
                    val barHeight = (barAreaHeight.value * ratio).let { if (value > 0) it.coerceAtLeast(4f) else 0f }
                    Box(
                        modifier = Modifier
                            .width(barAreaHeight / 2.5f)
                            .height(barHeight.dp)
                            .background(barColor, RoundedCornerShape(4.dp)),
                    )
                }
                Spacer(Modifier.height(4.dp))
                Text(value.toString(), style = MaterialTheme.typography.labelSmall, color = cc.heading, fontWeight = FontWeight.SemiBold)
                Text(label, style = MaterialTheme.typography.labelSmall, color = cc.muted, maxLines = 1)
            }
        }
    }
}
