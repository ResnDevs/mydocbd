package health.connectedcare.app.designsystem.component

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import health.connectedcare.app.designsystem.theme.CcShape
import health.connectedcare.app.designsystem.theme.CcSpacing
import health.connectedcare.app.designsystem.theme.LocalCcColors

/** Tinted (no border) metric tile — big value + small label, background = [LocalCcColors.bgSoft]. */
@Composable
fun CcStatTile(label: String, value: String, modifier: Modifier = Modifier) {
    val cc = LocalCcColors.current
    Column(
        modifier = modifier
            .background(cc.bgSoft, CcShape.card)
            .padding(CcSpacing.md),
    ) {
        Text(value, style = MaterialTheme.typography.headlineMedium, color = cc.primary, fontWeight = FontWeight.Bold)
        Text(label, style = MaterialTheme.typography.bodySmall, color = cc.muted)
    }
}
