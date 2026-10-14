package com.mydocbd.feature.assistant

import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.DocumentScanner
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import com.mydocbd.data.DynamicRepository
import com.mydocbd.designsystem.CcSpace
import com.mydocbd.designsystem.CcType
import com.mydocbd.ui.*
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/**
 * Read a printed report into structured values, behind human review.
 *
 * The model proposes; a person confirms. Nothing reaches the patient record as
 * a value until someone has looked at it, because an OCR misread of a potassium
 * result is not a typo — it is a clinical error with a number attached. Every
 * row therefore starts unconfirmed and editable, and the original text the model
 * saw is kept next to the corrected value.
 */
@Composable
fun ReportExtractionScreen(
    repo: DynamicRepository,
    reportId: String,
    onBack: () -> Unit,
) {
    val remote = rememberRemote(reportId) { repo.get("reports/$reportId/extraction") }
    val edits = remember(reportId) { mutableStateMapOf<String, String>() }
    val confirmed = remember(reportId) { mutableStateMapOf<String, Boolean>() }
    var note by remember { mutableStateOf<String?>(null) }
    var failed by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    MdScreen {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack) {
                Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
            }
            Text(
                "Read report values",
                fontWeight = FontWeight.Bold,
                fontSize = CcType.lg,
                color = MaterialTheme.colorScheme.onSurface,
            )
        }

        note?.let { MdBanner(it, if (failed) MdTone.Danger else MdTone.Success, onDismiss = { note = null }) }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val root = remote.data
            val status = root.firstText("status") ?: "none"
            val values = root.at("values").list().filterIsInstance<JsonObject>()

            if (status == "none" || values.isEmpty()) {
                MdCard {
                    MdEmptyState(
                        if (status == "failed") "Could not read that report" else "Nothing read yet",
                        root.firstText("error")
                            ?: "Run the reader over the uploaded page. A clear photo of a printed report works; handwriting does not.",
                        Icons.Filled.DocumentScanner,
                    )
                    Box(Modifier.padding(CcSpace.s4)) {
                        MdPrimaryButton(
                            if (status == "failed") "Try again" else "Read the values",
                            {
                                busy = true
                                scope.launch {
                                    repo.post("reports/$reportId/extraction").fold(
                                        { note = "Read. Check every row before confirming."; failed = false },
                                        { note = it.message; failed = true },
                                    )
                                    busy = false
                                    remote.reload()
                                }
                            },
                            Modifier.fillMaxWidth(),
                            loading = busy,
                        )
                    }
                }
                return@MdPageState
            }

            MdBanner(
                "A model read these. Nothing is saved to the record until you confirm it, " +
                    "and anything you change is kept alongside what the model originally saw.",
                MdTone.Warning,
            )

            MdCard {
                MdCardHeader(
                    "Values",
                    badge = { MdBadge("${values.count { confirmed[it.firstText("id")] == true || it.bool("confirmed") == true }} of ${values.size} confirmed") },
                    action = { root.firstText("model")?.let { Text(it, fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant) } },
                )
                values.forEach { v ->
                    val id = v.firstText("id") ?: return@forEach
                    val isOn = confirmed[id] ?: (v.bool("confirmed") == true)
                    val current = edits[id] ?: v.firstText("value").orEmpty()
                    val original = v.firstText("originalValue")

                    Column(Modifier.padding(horizontal = CcSpace.s4, vertical = CcSpace.s3)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                v.firstText("analyte") ?: "Value",
                                fontWeight = FontWeight.SemiBold,
                                fontSize = CcType.base,
                                color = MaterialTheme.colorScheme.onSurface,
                                modifier = Modifier.weight(1f),
                            )
                            v.firstText("abnormal")?.let { MdBadge(if (it == "low") "▼ low" else "▲ high", MdTone.Danger) }
                            Checkbox(checked = isOn, onCheckedChange = { confirmed[id] = it })
                        }
                        MdField(
                            label = listOfNotNull("Value", v.firstText("unit")?.let { "($it)" }).joinToString(" "),
                            value = current,
                            onValueChange = { edits[id] = it },
                        )
                        v.firstText("refText")?.let {
                            Text("Reference: $it", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        if (original != null && original != current) {
                            Text(
                                "Model read: $original",
                                fontSize = CcType.xs,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                    HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                }
            }

            MdPrimaryButton(
                "Save review",
                {
                    busy = true
                    scope.launch {
                        repo.patch(
                            "reports/$reportId/extraction",
                            buildJsonObject {
                                put("values", buildJsonArray {
                                    values.forEach { v ->
                                        val id = v.firstText("id") ?: return@forEach
                                        add(buildJsonObject {
                                            put("id", id)
                                            put("value", edits[id] ?: v.firstText("value").orEmpty())
                                            put("confirmed", confirmed[id] ?: (v.bool("confirmed") == true))
                                        })
                                    }
                                })
                            },
                        ).fold(
                            { note = "Review saved."; failed = false },
                            { note = it.message; failed = true },
                        )
                        busy = false
                        remote.reload()
                    }
                },
                Modifier.fillMaxWidth(),
                loading = busy,
            )
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}
