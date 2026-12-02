package com.mydocbd.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.mydocbd.designsystem.CcSpace
import com.mydocbd.designsystem.CcType
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/** Submits a typed JSON body to one endpoint. Supplied by the app so :core:ui stays network-free. */
typealias JsonSubmit = suspend (String, JsonObject) -> Result<JsonElement>

/**
 * One input field in a row action dialog.
 *
 * Only the small set of primitives the bounded Q5 actions actually need: text,
 * multiline notes, bounded integers/decimals, single-select chips and toggles.
 */
sealed class ActionField(
    val key: String,
    val label: String,
    val required: Boolean = true,
) {
    class Text(
        key: String,
        label: String,
        val placeholder: String? = null,
        required: Boolean = true,
        val minLength: Int = 0,
        val maxLength: Int = 500,
        val defaultValue: String = "",
    ) : ActionField(key, label, required)

    class Multiline(
        key: String,
        label: String,
        val placeholder: String? = null,
        required: Boolean = true,
        val minLength: Int = 0,
        val maxLength: Int = 2000,
        val lines: Int = 3,
        val defaultValue: String = "",
    ) : ActionField(key, label, required)

    class IntField(
        key: String,
        label: String,
        val placeholder: String? = null,
        required: Boolean = true,
        val min: Int? = null,
        val max: Int? = null,
        val defaultValue: String = "",
    ) : ActionField(key, label, required)

    class DecimalField(
        key: String,
        label: String,
        val placeholder: String? = null,
        required: Boolean = true,
        val min: Double? = null,
        val max: Double? = null,
        val defaultValue: String = "",
    ) : ActionField(key, label, required)

    class Choice(
        key: String,
        label: String,
        val options: List<String>,
        val optionLabels: Map<String, String> = emptyMap(),
        required: Boolean = true,
        val defaultValue: String = options.firstOrNull().orEmpty(),
    ) : ActionField(key, label, required)

    class Toggle(
        key: String,
        label: String,
        val defaultValue: Boolean = false,
    ) : ActionField(key, label, required = false)
}

/**
 * One row-level write action on a [RemoteListScreen].
 *
 * [path] supports `{field}` or `{nested.field}` placeholders resolved against
 * the tapped row (e.g. `observations/escalations/{id}/acknowledge`).
 * [whenRow] hides the button on rows already in a terminal state, while the
 * server remains the authority on permissions and transitions.
 */
data class ActionSpec(
    val label: String,
    val path: String,
    val fields: List<ActionField> = emptyList(),
    val confirmTitle: String? = null,
    val confirmBody: String? = null,
    val submitLabel: String = label,
    val successMessage: String = "Saved.",
    val primary: Boolean = true,
    val whenRow: (JsonObject) -> Boolean = { true },
)

private val PLACEHOLDER = Regex("""\{([a-zA-Z0-9_.]+)\}""")

/** Extracts an unformatted primitive string from [row] for URL interpolation. */
internal fun rawValue(row: JsonObject, path: String): String? {
    val el = row.at(path) as? JsonPrimitive ?: return null
    val text = el.content.trim()
    return text.takeIf { it.isNotEmpty() && text != "null" }
}

/** Resolves `{key}` placeholders in [template] against [row]. */
fun resolveActionPath(template: String, row: JsonObject): Result<String> {
    var missing: String? = null
    val resolved = PLACEHOLDER.replace(template) { m ->
        val key = m.groupValues[1]
        val v = rawValue(row, key)
        if (v == null) {
            if (missing == null) missing = key
            ""
        } else {
            v
        }
    }
    return if (missing != null) {
        Result.failure(IllegalArgumentException("Record is missing required identifier '$missing'."))
    } else {
        Result.success(resolved)
    }
}

/** Initial form map populated with each field's default value. */
fun defaultActionValues(fields: List<ActionField>): Map<String, String> =
    fields.associate { f ->
        f.key to when (f) {
            is ActionField.Text -> f.defaultValue
            is ActionField.Multiline -> f.defaultValue
            is ActionField.IntField -> f.defaultValue
            is ActionField.DecimalField -> f.defaultValue
            is ActionField.Choice -> f.defaultValue
            is ActionField.Toggle -> f.defaultValue.toString()
        }
    }

/** Validates and converts user-entered strings into the typed JSON payload the API expects. */
fun buildActionPayload(fields: List<ActionField>, values: Map<String, String>): Result<JsonObject> {
    val errors = mutableListOf<String>()
    val payload = buildJsonObject {
        for (f in fields) {
            val raw = values[f.key].orEmpty().trim()
            when (f) {
                is ActionField.Text -> {
                    if (raw.isEmpty()) {
                        if (f.required) errors += "${f.label} is required."
                    } else {
                        if (raw.length < f.minLength) errors += "${f.label} must be at least ${f.minLength} characters."
                        if (raw.length > f.maxLength) errors += "${f.label} must be at most ${f.maxLength} characters."
                        put(f.key, raw)
                    }
                }
                is ActionField.Multiline -> {
                    if (raw.isEmpty()) {
                        if (f.required) errors += "${f.label} is required."
                    } else {
                        if (raw.length < f.minLength) errors += "${f.label} must be at least ${f.minLength} characters."
                        if (raw.length > f.maxLength) errors += "${f.label} must be at most ${f.maxLength} characters."
                        put(f.key, raw)
                    }
                }
                is ActionField.IntField -> {
                    if (raw.isEmpty()) {
                        if (f.required) errors += "${f.label} is required."
                    } else {
                        val n = raw.toIntOrNull()
                        if (n == null) {
                            errors += "${f.label} must be a whole number."
                        } else {
                            if (f.min != null && n < f.min) errors += "${f.label} must be at least ${f.min}."
                            if (f.max != null && n > f.max) errors += "${f.label} must be at most ${f.max}."
                            put(f.key, n)
                        }
                    }
                }
                is ActionField.DecimalField -> {
                    if (raw.isEmpty()) {
                        if (f.required) errors += "${f.label} is required."
                    } else {
                        val n = raw.toDoubleOrNull()
                        if (n == null || n.isNaN() || n.isInfinite()) {
                            errors += "${f.label} must be a number."
                        } else {
                            if (f.min != null && n < f.min) errors += "${f.label} must be at least ${f.min}."
                            if (f.max != null && n > f.max) errors += "${f.label} must be at most ${f.max}."
                            put(f.key, n)
                        }
                    }
                }
                is ActionField.Choice -> {
                    if (raw.isEmpty()) {
                        if (f.required) errors += "Choose ${f.label.lowercase()}."
                    } else if (raw !in f.options) {
                        errors += "${f.label} has an invalid selection."
                    } else {
                        put(f.key, raw)
                    }
                }
                is ActionField.Toggle -> {
                    put(f.key, raw.equals("true", ignoreCase = true))
                }
            }
        }
    }
    return if (errors.isNotEmpty()) {
        Result.failure(IllegalArgumentException(errors.first()))
    } else {
        Result.success(payload)
    }
}

/** Renders eligible [ActionSpec] buttons for one expanded row and hosts its dialog. */
@Composable
fun RowActionsBar(
    row: JsonObject,
    actions: List<ActionSpec>,
    submit: JsonSubmit,
    onSuccess: (String) -> Unit,
) {
    val eligible = remember(row, actions) { actions.filter { it.whenRow(row) } }
    if (eligible.isEmpty()) return

    var active by remember(row) { mutableStateOf<ActionSpec?>(null) }
    var inlineError by remember(row) { mutableStateOf<String?>(null) }
    var runningLabel by remember(row) { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()

    Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
        inlineError?.let { err ->
            MdBanner(err, MdTone.Danger, onDismiss = { inlineError = null })
        }
        Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(CcSpace.s2),
        ) {
            eligible.forEach { spec ->
                val busy = runningLabel == spec.label
                val onTap: () -> Unit = {
                    inlineError = null
                    if (spec.fields.isNotEmpty() || spec.confirmTitle != null) {
                        active = spec
                    } else {
                        scope.launch {
                            runningLabel = spec.label
                            val pathRes = resolveActionPath(spec.path, row)
                            pathRes.fold(
                                onSuccess = { path ->
                                    submit(path, buildJsonObject {}).fold(
                                        onSuccess = { onSuccess(spec.successMessage) },
                                        onFailure = { inlineError = it.message ?: "Request failed." },
                                    )
                                },
                                onFailure = { inlineError = it.message ?: "Missing identifier." },
                            )
                            runningLabel = null
                        }
                    }
                }
                if (spec.primary) {
                    MdPrimaryButton(
                        text = spec.label,
                        onClick = onTap,
                        modifier = Modifier.weight(1f),
                        enabled = runningLabel == null,
                        loading = busy,
                    )
                } else {
                    MdGhostButton(
                        text = spec.label,
                        onClick = onTap,
                        modifier = Modifier.weight(1f),
                        enabled = runningLabel == null,
                    )
                }
            }
        }
    }

    active?.let { spec ->
        ActionFormDialog(
            spec = spec,
            row = row,
            submit = submit,
            onDismiss = { active = null },
            onDone = { msg ->
                active = null
                onSuccess(msg)
            },
        )
    }
}

@Composable
private fun ActionFormDialog(
    spec: ActionSpec,
    row: JsonObject,
    submit: JsonSubmit,
    onDismiss: () -> Unit,
    onDone: (String) -> Unit,
) {
    var values by remember(spec, row) { mutableStateOf(defaultActionValues(spec.fields)) }
    var error by remember(spec, row) { mutableStateOf<String?>(null) }
    var submitting by remember(spec, row) { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    AlertDialog(
        onDismissRequest = { if (!submitting) onDismiss() },
        title = { Text(spec.confirmTitle ?: spec.label) },
        text = {
            Column(
                Modifier.fillMaxWidth().verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(CcSpace.s3),
            ) {
                spec.confirmBody?.let {
                    Text(it, fontSize = CcType.sm, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                error?.let { MdBanner(it, MdTone.Danger, onDismiss = { error = null }) }
                spec.fields.forEach { field ->
                    when (field) {
                        is ActionField.Text -> MdField(
                            label = field.label,
                            value = values[field.key].orEmpty(),
                            onValueChange = { v -> values = values + (field.key to v) },
                            placeholder = field.placeholder,
                            enabled = !submitting,
                        )
                        is ActionField.Multiline -> MdField(
                            label = field.label,
                            value = values[field.key].orEmpty(),
                            onValueChange = { v -> values = values + (field.key to v) },
                            placeholder = field.placeholder,
                            lines = field.lines,
                            enabled = !submitting,
                        )
                        is ActionField.IntField -> MdField(
                            label = field.label,
                            value = values[field.key].orEmpty(),
                            onValueChange = { v -> values = values + (field.key to v) },
                            placeholder = field.placeholder,
                            numeric = true,
                            enabled = !submitting,
                        )
                        is ActionField.DecimalField -> MdField(
                            label = field.label,
                            value = values[field.key].orEmpty(),
                            onValueChange = { v -> values = values + (field.key to v) },
                            placeholder = field.placeholder,
                            numeric = true,
                            enabled = !submitting,
                        )
                        is ActionField.Choice -> {
                            Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s1)) {
                                Text(field.label, fontSize = CcType.sm, fontWeight = FontWeight.Medium)
                                MdChips(
                                    options = field.options,
                                    selected = values[field.key],
                                    onSelect = { v -> if (!submitting) values = values + (field.key to v) },
                                    labels = { opt -> field.optionLabels[opt] ?: opt },
                                )
                            }
                        }
                        is ActionField.Toggle -> {
                            Row(
                                Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Text(field.label, fontSize = CcType.base, modifier = Modifier.weight(1f))
                                Switch(
                                    checked = values[field.key].equals("true", ignoreCase = true),
                                    onCheckedChange = { on -> values = values + (field.key to on.toString()) },
                                    enabled = !submitting,
                                )
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            Button(
                enabled = !submitting,
                onClick = {
                    error = null
                    val pathRes = resolveActionPath(spec.path, row)
                    val path = pathRes.getOrElse { error = it.message; return@Button }
                    val bodyRes = buildActionPayload(spec.fields, values)
                    val body = bodyRes.getOrElse { error = it.message; return@Button }
                    scope.launch {
                        submitting = true
                        submit(path, body).fold(
                            onSuccess = { onDone(spec.successMessage) },
                            onFailure = { error = it.message ?: "Request failed." },
                        )
                        submitting = false
                    }
                },
            ) {
                if (submitting) {
                    CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp)
                    Spacer(Modifier.width(CcSpace.s2))
                }
                Text(spec.submitLabel)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, enabled = !submitting) { Text("Cancel") }
        },
    )
}
