package health.connectedcare.app.designsystem.component

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import health.connectedcare.app.designsystem.theme.LocalCcColors

/** Brand lockup used on auth/public screens: gradient "C" badge + "Connected Care". Mirrors the web. */
@Composable
fun CcBrandHeader(modifier: Modifier = Modifier) {
    val cc = LocalCcColors.current
    Row(modifier, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Box(
            Modifier
                .size(44.dp)
                .clip(RoundedCornerShape(12.dp))
                .background(Brush.linearGradient(listOf(Color(0xFF8CB9F3), Color(0xFFA6CCC1)))),
            contentAlignment = Alignment.Center,
        ) {
            Text("C", color = Color(0xFF13122A), fontWeight = FontWeight.Bold, fontSize = 22.sp)
        }
        Column {
            Text("Connected Care", style = MaterialTheme.typography.titleLarge, color = cc.heading, fontWeight = FontWeight.Bold)
        }
    }
}
