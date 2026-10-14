package com.mydocbd.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.mydocbd.designsystem.*

/**
 * The rest of the shared vocabulary: rows, fields, banners, buttons.
 *
 * Same rule as Primitives.kt — no screen hard-codes a dp or a hex, so a token
 * change in the web's stylesheet still lands everywhere here after a regenerate.
 */

/** A scrolling page with the standard gutter. Every screen's outermost layer. */
@Composable
fun MdScreen(
    modifier: Modifier = Modifier,
    gap: androidx.compose.ui.unit.Dp = CcSpace.s4,
    content: @Composable ColumnScope.() -> Unit,
) = Column(
    modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(CcSpace.s4),
    verticalArrangement = Arrangement.spacedBy(gap),
    content = content,
)

/**
 * One record in a list.
 *
 * [trailing] sits hard right and [meta] under the subtitle, which is how the
 * web's `.qrow` reads: identity first, then context, then the figure.
 */
@Composable
fun MdRow(
    title: String,
    subtitle: String? = null,
    meta: String? = null,
    trailing: String? = null,
    lead: String? = null,
    badge: (@Composable () -> Unit)? = null,
    onClick: (() -> Unit)? = null,
    expanded: Boolean = false,
    detail: (@Composable () -> Unit)? = null,
) {
    // A row that carries a detail is expandable whether or not the caller wanted
    // to own that state, so the chevron is never an affordance that does nothing.
    var selfOpen by remember { mutableStateOf(false) }
    val open = if (onClick != null) expanded else selfOpen
    val activate: (() -> Unit)? = onClick ?: detail?.let { { selfOpen = !selfOpen } }

    // One row, one stop for a screen reader.
    //
    // Without merging, every row published its title, subtitle, meta and
    // trailing value as separate focusable nodes: a patient list read as
    // "A11y Patient 1", "01800000001", "O+" — three swipes per person, and a
    // blood group announced with nothing to attach it to. A fifty-patient list
    // was a hundred and fifty stops. Merged, each row is announced as one
    // sentence, and an expandable row says whether it is open.
    val rowLabel = listOfNotNull(lead, title, subtitle, meta, trailing).joinToString(", ")
    val openState = if (open) "Expanded" else "Collapsed"

    Column(
        Modifier
            .fillMaxWidth()
            .let { if (activate != null) it.clickable(onClick = activate) else it }
            .semantics(mergeDescendants = true) {
                contentDescription = rowLabel
                if (detail != null) stateDescription = openState
            },
    ) {
        Row(
            Modifier.fillMaxWidth().padding(horizontal = CcSpace.s4, vertical = CcSpace.s3),
            horizontalArrangement = Arrangement.spacedBy(CcSpace.s3),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            lead?.let {
                Text(
                    it,
                    fontWeight = FontWeight.Bold,
                    fontSize = CcType.base,
                    color = MaterialTheme.colorScheme.primary,
                )
            }
            Column(Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                    Text(
                        title,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = CcType.base,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f, fill = false),
                    )
                    badge?.invoke()
                }
                subtitle?.let {
                    Text(it, fontSize = CcType.sm, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2, overflow = TextOverflow.Ellipsis)
                }
                meta?.let {
                    Text(it, fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2, overflow = TextOverflow.Ellipsis)
                }
            }
            trailing?.let {
                Text(it, fontSize = CcType.sm, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.onSurface)
            }
            if (detail != null) {
                Icon(
                    Icons.Filled.ChevronRight,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.size(18.dp).rotate(if (open) 90f else 0f),
                )
            }
        }
        if (open && detail != null) {
            Column(Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.surfaceVariant).padding(CcSpace.s4)) {
                detail()
            }
        }
        HorizontalDivider(color = MaterialTheme.colorScheme.outline)
    }
}

/** Label above, value below — the readable form of one server field. */
@Composable
fun MdKeyValue(label: String, value: String) {
    Column(Modifier.fillMaxWidth().padding(vertical = CcSpace.s1)) {
        Text(label, fontSize = CcType.x2xs, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(value, fontSize = CcType.base, color = MaterialTheme.colorScheme.onSurface)
    }
}

@Composable
fun MdSearchField(value: String, onValueChange: (String) -> Unit, placeholder: String = "Search") {
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        placeholder = { Text(placeholder) },
        leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
        singleLine = true,
        modifier = Modifier.fillMaxWidth(),
    )
}

/** A labelled text input. Numeric and multiline variants, nothing else. */
@Composable
fun MdField(
    label: String,
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    placeholder: String? = null,
    numeric: Boolean = false,
    lines: Int = 1,
    enabled: Boolean = true,
    password: Boolean = false,
) {
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        label = { Text(label) },
        placeholder = placeholder?.let { { Text(it) } },
        singleLine = lines == 1,
        minLines = lines,
        enabled = enabled,
        visualTransformation = if (password) androidx.compose.ui.text.input.PasswordVisualTransformation() else androidx.compose.ui.text.input.VisualTransformation.None,
        keyboardOptions = KeyboardOptions(
            keyboardType = if (numeric) KeyboardType.Number else KeyboardType.Text,
            imeAction = if (lines == 1) ImeAction.Next else ImeAction.Default,
        ),
        modifier = modifier.fillMaxWidth(),
    )
}

/** Inline result of an action — the app never uses a bare toast for an error. */
@Composable
fun MdBanner(text: String, tone: MdTone = MdTone.Info, onDismiss: (() -> Unit)? = null) {
    val dark = Md.isDark
    val (bg, fg) = when (tone) {
        MdTone.Success -> (if (dark) CcDark.TintSuccess else CcLight.TintSuccess) to (if (dark) CcDark.ColorSuccess else Color(0xFF15803D))
        MdTone.Danger -> (if (dark) CcDark.TintPink else CcLight.TintPink) to (if (dark) CcDark.ColorDangerText else CcLight.ColorDangerText)
        MdTone.Warning -> (if (dark) CcDark.TintOrange else CcLight.TintOrange) to (if (dark) CcDark.ColorWarnText else CcLight.ColorWarnText)
        else -> (if (dark) CcDark.TintBlue else CcLight.TintBlue) to (if (dark) CcDark.ColorSkyText else CcLight.ColorSkyText)
    }
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(CcRadius.card)).background(bg).padding(CcSpace.s3),
        horizontalArrangement = Arrangement.spacedBy(CcSpace.s2),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(text, color = fg, fontSize = CcType.sm, fontWeight = FontWeight.Medium, modifier = Modifier.weight(1f))
        onDismiss?.let {
            TextButton(onClick = it, contentPadding = PaddingValues(horizontal = CcSpace.s2)) {
                Text("Dismiss", color = fg, fontSize = CcType.xs)
            }
        }
    }
}

@Composable
fun MdPrimaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    loading: Boolean = false,
) {
    Button(
        onClick = onClick,
        enabled = enabled && !loading,
        modifier = modifier.heightIn(min = 44.dp),
        colors = ButtonDefaults.buttonColors(containerColor = Md.accent.primary),
    ) {
        if (loading) {
            CircularProgressIndicator(Modifier.size(16.dp), color = Color.White, strokeWidth = 2.dp)
            Spacer(Modifier.width(CcSpace.s2))
        }
        Text(text, fontSize = CcType.base, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
fun MdGhostButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    OutlinedButton(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.heightIn(min = 44.dp),
    ) { Text(text, fontSize = CcType.base) }
}

/**
 * A button for something that cannot be undone: it asks first.
 *
 * Verifying a lab result and voiding an invoice are both one tap from a bench
 * phone, and both are irreversible on the server, so neither gets a bare button.
 */
@Composable
fun MdConfirmButton(
    text: String,
    confirmTitle: String,
    confirmBody: String,
    onConfirm: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    loading: Boolean = false,
) {
    var asking by remember { mutableStateOf(false) }
    MdPrimaryButton(text, { asking = true }, modifier, enabled, loading)
    if (asking) {
        AlertDialog(
            onDismissRequest = { asking = false },
            title = { Text(confirmTitle) },
            text = { Text(confirmBody) },
            confirmButton = {
                TextButton(onClick = { asking = false; onConfirm() }) { Text("Yes, continue") }
            },
            dismissButton = { TextButton(onClick = { asking = false }) { Text("Cancel") } },
        )
    }
}

/** Single-select chips — chamber pickers, status filters, dose forms. */
@Composable
fun MdChips(options: List<String>, selected: String?, onSelect: (String) -> Unit, labels: (String) -> String = { it }) {
    Row(
        Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(CcSpace.s2),
    ) {
        options.forEach { opt ->
            val on = opt == selected
            FilterChip(
                selected = on,
                onClick = { onSelect(opt) },
                label = { Text(labels(opt), fontSize = CcType.sm) },
                leadingIcon = if (on) { { Icon(Icons.Filled.Check, null, Modifier.size(16.dp)) } } else null,
                colors = FilterChipDefaults.filterChipColors(
                    selectedContainerColor = Md.accent.tint,
                    selectedLabelColor = Md.accent.primary,
                    selectedLeadingIconColor = Md.accent.primary,
                ),
            )
        }
    }
}

/** Stat tiles in rows of [perRow], so eight figures don't become eight lines. */
@Composable
fun MdStatGrid(stats: List<Pair<String, String>>, perRow: Int = 2) {
    Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
        stats.chunked(perRow).forEach { chunk ->
            // Intrinsic height: one tile whose label wraps to two lines must not
            // leave its neighbours short — a ragged KPI row reads as a layout bug.
            Row(
                horizontalArrangement = Arrangement.spacedBy(CcSpace.s3),
                modifier = Modifier.fillMaxWidth().height(IntrinsicSize.Min),
            ) {
                chunk.forEach { (label, value) ->
                    MdStatTile(value, label, Modifier.weight(1f).fillMaxHeight())
                }
                repeat(perRow - chunk.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}

/** Status text to badge tone. Shared so two screens never disagree on a colour. */
fun toneFor(status: String?): MdTone = when (status?.lowercase()?.replace('_', ' ')) {
    null -> MdTone.Neutral
    "active", "paid", "verified", "completed", "complete", "confirmed", "issued",
    "approved", "released", "ok", "healthy", "success", "delivered", "yes",
    -> MdTone.Success
    "waiting", "pending", "partial", "draft", "in progress", "in room", "scheduled",
    "processing", "requested", "due", "collected",
    -> MdTone.Warning
    "cancelled", "canceled", "void", "voided", "failed", "no show", "no-show",
    "expired", "overdue", "blocked", "inactive", "declined", "error", "abnormal",
    -> MdTone.Danger
    else -> MdTone.Info
}
