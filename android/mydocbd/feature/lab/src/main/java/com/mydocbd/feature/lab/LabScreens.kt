package com.mydocbd.feature.lab

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Science
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import com.mydocbd.data.DynamicRepository
import com.mydocbd.designsystem.CcSpace
import com.mydocbd.designsystem.CcType
import com.mydocbd.ui.*
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

private val STATUSES = listOf("Open", "All", "requested", "sample_collected", "in_progress", "resulted", "verified")

/**
 * The bench worklist, and one order's results behind it.
 *
 * Master and detail share one destination rather than taking a route argument:
 * a technologist works one order at a time and needs the way back to be the
 * same gesture every time, not a route that can be deep-linked into with a
 * stale id.
 */
@Composable
fun LabWorklistScreen(repo: DynamicRepository) {
    var openOrder by remember { mutableStateOf<String?>(null) }
    var filter by remember { mutableStateOf("Open") }

    val id = openOrder
    if (id != null) {
        LabOrderScreen(repo, id, onBack = { openOrder = null })
        return
    }

    val remote = rememberRemote(filter) {
        repo.get("lab/worklist" + if (filter == "Open") "" else "?status=${filter.lowercase()}")
    }

    Column(Modifier.fillMaxSize()) {
        Box(Modifier.padding(horizontal = CcSpace.s4, vertical = CcSpace.s3)) {
            MdChips(STATUSES, filter, { filter = it }, labels = { humanizeKey(it) })
        }
        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows().filterIsInstance<JsonObject>()
            if (rows.isEmpty()) {
                MdEmptyState("Nothing on the bench", "Orders raised by a doctor or the desk appear here.", Icons.Filled.Science)
            } else {
                LazyColumn {
                    items(rows) { o ->
                        val resulted = o.int("resulted") ?: 0
                        val count = o.int("itemCount") ?: 0
                        val abnormal = o.int("abnormalCount") ?: 0
                        val status = o.firstText("status")
                        MdRow(
                            title = o.firstText("patient.name") ?: "Patient",
                            subtitle = listOfNotNull(
                                o.firstText("accession")?.let { "Accession $it" },
                                "$resulted of $count entered",
                            ).joinToString(" · "),
                            meta = o.at("items").list().mapNotNull { it.firstText("name") }.joinToString(", ").ifBlank { null },
                            trailing = if (abnormal > 0) "$abnormal abnormal" else null,
                            badge = status?.let { { MdBadge(humanizeKey(it), toneFor(it)) } },
                            onClick = { openOrder = o.firstText("id") },
                        )
                    }
                }
            }
        }
    }
}

/**
 * Result entry and verification for one order.
 *
 * Two rules are the server's, and this screen does not try to soften either.
 * Reference ranges are shown but never sent — the API resolves them from the
 * catalogue against this patient's age and sex, so a bench phone cannot submit
 * a range that makes an abnormal value look normal. And verification is
 * one-way: once signed, the results are immutable, and only then do they reach
 * the patient or the referring doctor.
 */
@Composable
fun LabOrderScreen(repo: DynamicRepository, orderId: String, onBack: () -> Unit) {
    val remote = rememberRemote(orderId) { repo.get("lab/orders/$orderId") }
    val values = remember(orderId) { mutableStateMapOf<String, String>() }
    var seeded by remember(orderId) { mutableStateOf(false) }

    MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
        val order = remote.data.jobj() ?: return@MdPageState
        val expected = order.at("expected").list().filterIsInstance<JsonObject>()
        val results = order.at("results").list().filterIsInstance<JsonObject>()
        val verified = order.firstText("verifiedAt") != null
        val accession = order.firstText("accession")

        // Seed from what is already entered, else from the expected analytes.
        if (!seeded) {
            results.forEach { r -> r.firstText("analyte")?.let { a -> values[a] = r.firstText("value") ?: "" } }
            seeded = true
        }

        val rowsToShow = if (expected.isNotEmpty()) expected else results
        val filled = rowsToShow.count { r -> values[r.firstText("analyte") ?: ""]?.isNotBlank() == true }

        val save = rememberAction(onDone = remote.reload) {
            repo.put(
                "lab/orders/$orderId/results",
                buildJsonObject {
                    put("results", buildJsonArray {
                        rowsToShow.forEach { r ->
                            val analyte = r.firstText("analyte") ?: return@forEach
                            val v = values[analyte]?.trim().orEmpty()
                            if (v.isEmpty()) return@forEach
                            add(buildJsonObject {
                                put("analyte", analyte)
                                put("value", v)
                                r.firstText("unit")?.let { put("unit", it) }
                                r.firstText("testId")?.let { put("testId", it) }
                                r.firstText("orderItemId")?.let { put("orderItemId", it) }
                            })
                        }
                    })
                },
            ).map { "Saved. Nothing is released until it is verified." }
        }

        val collect = rememberAction(onDone = remote.reload) {
            repo.post("lab/orders/$orderId/specimen", buildJsonObject { put("specimenType", "Blood") })
                .map { res -> "Accession ${res.firstText("accession", "specimen.accession") ?: ""} created." }
        }

        val verify = rememberAction(onDone = remote.reload) {
            repo.post("lab/orders/$orderId/verify").map { res ->
                "Verified — ${res.firstText("released") ?: ""} result(s) released."
            }
        }

        MdScreen {
            Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = onBack) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back to worklist")
                }
                Column {
                    Text(
                        order.firstText("patient.name") ?: "Patient",
                        fontWeight = FontWeight.Bold,
                        fontSize = CcType.lg,
                        color = MaterialTheme.colorScheme.onSurface,
                    )
                    Text(
                        listOfNotNull(
                            order.firstText("patient.age")?.let { "$it y" },
                            order.firstText("patient.sex"),
                            accession,
                        ).joinToString(" · "),
                        fontSize = CcType.sm,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }

            listOf(save, collect, verify).firstOrNull { it.message != null }?.let { a ->
                MdBanner(a.message!!, if (a.failed) MdTone.Danger else MdTone.Success, onDismiss = a.clear)
            }

            if (verified) {
                MdBanner(
                    "Verified and released to the patient and the referring doctor. Results are locked; a correction needs a new order.",
                    MdTone.Success,
                )
            } else {
                MdBanner(
                    "Nothing here is visible to the patient or the referring doctor until it is verified. " +
                        "Reference ranges shown are the ones for this patient's age and sex.",
                    MdTone.Warning,
                )
            }

            if (accession == null && !verified) {
                MdCard {
                    MdCardHeader("Specimen")
                    Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                        Text(
                            "No specimen logged. Accession it before entering results so the sample and the values stay tied together.",
                            fontSize = CcType.base,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        MdPrimaryButton("Collect and accession", collect.run, loading = collect.running)
                    }
                }
            }

            MdCard {
                MdCardHeader(
                    "Results",
                    badge = { MdBadge(if (verified) "Verified" else "$filled of ${rowsToShow.size} entered", if (verified) MdTone.Success else MdTone.Warning) },
                )
                if (rowsToShow.isEmpty()) {
                    MdEmptyState("No analytes on this order", "Add tests to the order from the catalogue first.")
                } else {
                    rowsToShow.forEach { r ->
                        val analyte = r.firstText("analyte") ?: return@forEach
                        val saved = results.firstOrNull { it.firstText("analyte") == analyte }
                        val abnormal = saved?.firstText("abnormal")
                        Column(Modifier.padding(horizontal = CcSpace.s4, vertical = CcSpace.s3)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(
                                    analyte,
                                    fontWeight = FontWeight.SemiBold,
                                    fontSize = CcType.base,
                                    color = MaterialTheme.colorScheme.onSurface,
                                    modifier = Modifier.weight(1f),
                                )
                                abnormal?.let {
                                    MdBadge(if (it == "low") "▼ low" else "▲ high", MdTone.Danger)
                                }
                            }
                            Spacer(Modifier.height(CcSpace.s2))
                            MdField(
                                label = listOfNotNull("Result", r.firstText("unit")?.let { "($it)" }).joinToString(" "),
                                value = values[analyte] ?: "",
                                onValueChange = { values[analyte] = it },
                                enabled = !verified,
                            )
                            r.firstText("refText")?.let {
                                Text("Reference: $it", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                        HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                    }
                }
            }

            if (!verified) {
                Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                    MdPrimaryButton("Save $filled", save.run, Modifier.weight(1f), enabled = filled > 0, loading = save.running)
                    MdConfirmButton(
                        "Verify & release",
                        confirmTitle = "Verify and release these results?",
                        confirmBody = "Once signed they cannot be edited, and they become visible to the patient and the referring doctor.",
                        onConfirm = verify.run,
                        modifier = Modifier.weight(1f),
                        enabled = results.isNotEmpty(),
                        loading = verify.running,
                    )
                }
            }
            Spacer(Modifier.height(CcSpace.s8))
        }
    }
}
