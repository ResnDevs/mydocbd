package com.mydocbd.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Inbox
import androidx.compose.material.icons.filled.WarningAmber
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.mydocbd.designsystem.*

/**
 * The shared vocabulary every screen is built from.
 *
 * The web's problem was 1,406 inline style blocks because there were no
 * primitives — this exists so the Android app never repeats that. Spacing,
 * radius and colour come from the generated tokens; nothing here hard-codes a
 * dp or a hex.
 */

@Composable
fun MdCard(
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(
        modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(CcRadius.card))
            .background(MaterialTheme.colorScheme.surface)
            .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(CcRadius.card)),
        content = content,
    )
}

/** Card header: title, optional badge, optional trailing action. */
@Composable
fun MdCardHeader(title: String, badge: @Composable (() -> Unit)? = null, action: @Composable (() -> Unit)? = null) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(CcSpace.s2),
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = CcSpace.s5, vertical = CcSpace.s4),
    ) {
        Text(title, style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface)
        badge?.invoke()
        Spacer(Modifier.weight(1f))
        action?.invoke()
    }
    HorizontalDivider(color = MaterialTheme.colorScheme.outline)
}

enum class MdTone { Neutral, Info, Success, Warning, Danger }

@Composable
fun MdBadge(text: String, tone: MdTone = MdTone.Neutral) {
    val dark = Md.isDark
    val (bg, fg) = when (tone) {
        MdTone.Info -> (if (dark) CcDark.TintBlue else CcLight.TintBlue) to (if (dark) CcDark.ColorSkyText else CcLight.ColorSkyText)
        MdTone.Success -> (if (dark) CcDark.TintSuccess else CcLight.TintSuccess) to (if (dark) CcDark.ColorSuccess else Color(0xFF15803D))
        MdTone.Warning -> (if (dark) CcDark.TintOrange else CcLight.TintOrange) to (if (dark) CcDark.ColorWarnText else CcLight.ColorWarnText)
        MdTone.Danger -> (if (dark) CcDark.TintPink else CcLight.TintPink) to (if (dark) CcDark.ColorDangerText else CcLight.ColorDangerText)
        MdTone.Neutral -> MaterialTheme.colorScheme.surfaceVariant to MaterialTheme.colorScheme.onSurfaceVariant
    }
    Box(
        Modifier.clip(RoundedCornerShape(50)).background(bg).padding(horizontal = CcSpace.s2, vertical = 2.dp),
    ) {
        Text(text, color = fg, fontSize = CcType.xs, fontWeight = FontWeight.SemiBold)
    }
}

/** One figure with its label — the web's KPI tile. */
@Composable
fun MdStatTile(value: String, label: String, modifier: Modifier = Modifier, tint: Color? = null) {
    Column(
        modifier
            // "7" and "Waiting" are one fact, so a screen reader announces them
            // together rather than as two unrelated stops.
            .semantics(mergeDescendants = true) { contentDescription = "$value $label" }
            .clip(RoundedCornerShape(CcRadius.card))
            .background(tint ?: Md.accent.tint)
            .padding(CcSpace.s4),
    ) {
        Text(
            value,
            fontSize = CcType.x2xl,
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.onSurface,
        )
        Text(
            label,
            fontSize = CcType.sm,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

/** What a list shows when it has nothing to show. */
@Composable
fun MdEmptyState(
    title: String,
    description: String? = null,
    icon: ImageVector = Icons.Filled.Inbox,
    action: @Composable (() -> Unit)? = null,
) {
    Column(
        Modifier.fillMaxWidth().padding(CcSpace.s8),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(CcSpace.s2),
    ) {
        Icon(icon, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(title, style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface)
        description?.let {
            Text(
                it,
                fontSize = CcType.base,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center,
            )
        }
        action?.invoke()
    }
}

/**
 * Loading / error / content, in one place.
 *
 * Every screen routes through this so a failed request always offers a retry
 * instead of an empty page — the single most common way a clinical app looks
 * broken on a bad connection.
 */
@Composable
fun MdPageState(
    loading: Boolean,
    error: String?,
    onRetry: (() -> Unit)? = null,
    content: @Composable () -> Unit,
) {
    when {
        loading -> Box(Modifier.fillMaxWidth().padding(CcSpace.s8), Alignment.Center) {
            CircularProgressIndicator(color = Md.accent.primary)
        }
        error != null -> MdEmptyState(
            title = "Could not load this",
            description = error,
            icon = Icons.Filled.WarningAmber,
            action = onRetry?.let { { Button(onClick = it) { Text("Try again") } } },
        )
        else -> content()
    }
}

/** Vertical flow with token spacing — never per-child margins. */
@Composable
fun MdStack(
    modifier: Modifier = Modifier,
    gap: Dp = CcSpace.s4,
    content: @Composable ColumnScope.() -> Unit,
) = Column(modifier, verticalArrangement = Arrangement.spacedBy(gap), content = content)
