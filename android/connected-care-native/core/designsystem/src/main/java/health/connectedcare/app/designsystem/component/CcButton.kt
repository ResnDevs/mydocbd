package health.connectedcare.app.designsystem.component

import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import health.connectedcare.app.designsystem.theme.CcShape
import health.connectedcare.app.designsystem.theme.LocalPortalAccent

enum class CcButtonSize { SM, DEF, LG }
enum class CcButtonVariant { PRIMARY, SOFT, GHOST, CTA, DANGER }

private fun padFor(size: CcButtonSize): PaddingValues = when (size) {
    CcButtonSize.SM -> PaddingValues(horizontal = 12.dp, vertical = 6.dp)
    CcButtonSize.DEF -> PaddingValues(horizontal = 16.dp, vertical = 10.dp)
    CcButtonSize.LG -> PaddingValues(horizontal = 20.dp, vertical = 14.dp)
}

@Composable
fun CcButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    size: CcButtonSize = CcButtonSize.DEF,
    variant: CcButtonVariant = CcButtonVariant.PRIMARY,
    enabled: Boolean = true,
) {
    val accent = LocalPortalAccent.current
    when (variant) {
        CcButtonVariant.GHOST -> OutlinedButton(
            onClick = onClick,
            enabled = enabled,
            modifier = modifier,
            shape = CcShape.btn,
            contentPadding = padFor(size),
        ) { Text(text) }
        else -> {
            val container = when (variant) {
                CcButtonVariant.PRIMARY -> accent.primary
                CcButtonVariant.SOFT -> accent.tintPrimary
                CcButtonVariant.CTA -> Color(0xFFF3C4D5)
                CcButtonVariant.DANGER -> Color(0xFFEF4444)
                CcButtonVariant.GHOST -> accent.primary
            }
            val content = when (variant) {
                CcButtonVariant.PRIMARY, CcButtonVariant.DANGER -> Color.White
                else -> accent.primary
            }
            Button(
                onClick = onClick,
                enabled = enabled,
                modifier = modifier,
                shape = CcShape.btn,
                colors = ButtonDefaults.buttonColors(containerColor = container, contentColor = content),
                contentPadding = padFor(size),
            ) { Text(text) }
        }
    }
}
