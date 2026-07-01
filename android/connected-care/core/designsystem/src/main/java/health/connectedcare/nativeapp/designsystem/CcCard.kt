package health.connectedcare.nativeapp.designsystem

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

@Composable
fun CcCard(
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit,
) {
    Card(
        modifier = modifier,
        colors = CardDefaults.cardColors(containerColor = CcColor.Surface),
        border = BorderStroke(1.dp, CcColor.TextSecondary.copy(alpha = 0.15f)),
    ) {
        Box(Modifier.padding(16.dp)) { content() }
    }
}
