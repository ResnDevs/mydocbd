package health.connectedcare.app.designsystem.component

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Card
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import health.connectedcare.app.designsystem.theme.CcShape
import health.connectedcare.app.designsystem.theme.CcSpacing
import health.connectedcare.app.designsystem.theme.LocalCcColors

@Composable
fun CcCard(
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit,
) {
    val cc = LocalCcColors.current
    Card(
        modifier = modifier,
        shape = CcShape.card,
        colors = CardDefaults.cardColors(containerColor = cc.bg, contentColor = cc.text),
        border = BorderStroke(1.dp, cc.border),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp),
    ) {
        Column(Modifier.padding(CcSpacing.md), content = content)
    }
}
