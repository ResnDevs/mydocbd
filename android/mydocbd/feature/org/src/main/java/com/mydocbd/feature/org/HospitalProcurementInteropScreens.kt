package com.mydocbd.feature.org

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import com.mydocbd.data.DynamicRepository
import com.mydocbd.designsystem.CcSpace
import com.mydocbd.designsystem.CcType
import com.mydocbd.ui.*
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/* ── PACS Connection (configure DICOMweb server) ───────────────────────────── */

@Composable
fun PacsConnectionScreen(repo: DynamicRepository) {
    val remote = rememberRemote("interop-pacs") { repo.get("interop/pacs") }

    var baseUrl by remember { mutableStateOf("") }
    var username by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }

    LaunchedEffect(remote.data) {
        val d = remote.data ?: return@LaunchedEffect
        if (d.bool("configured") == true) {
            baseUrl = d.firstText("baseUrl") ?: ""
            username = d.firstText("username") ?: ""
        }
    }

    val savePacs = rememberAction(onDone = remote.reload) {
        repo.put(
            "interop/pacs",
            buildJsonObject {
                put("baseUrl", baseUrl.trim())
                if (username.isNotBlank()) put("username", username.trim())
                if (password.isNotBlank()) put("password", password)
            },
        ).map {
            password = ""
            "PACS connection saved."
        }
    }

    MdScreen {
        savePacs.message?.let { MdBanner(it, if (savePacs.failed) MdTone.Danger else MdTone.Success, onDismiss = savePacs.clear) }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val configured = remote.data.bool("configured") == true
            val passwordSet = remote.data.bool("passwordSet") == true

            MdCard {
                MdCardHeader(
                    "DICOMweb PACS connection",
                    badge = { MdBadge(if (configured) "Configured" else "Not set", if (configured) MdTone.Success else MdTone.Neutral) },
                )
                Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                    Text(
                        "Connect your clinic's Orthanc or DICOMweb PACS server. Credentials stay on the server and are never sent to patients.",
                        fontSize = CcType.xs,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    MdField("DICOMweb Base URL", baseUrl, { baseUrl = it }, placeholder = "https://pacs.hospital.com/dicom-web")
                    MdField("Username (optional)", username, { username = it })
                    MdField(
                        if (passwordSet) "Password (leave blank to keep stored)" else "Password (optional)",
                        password,
                        { password = it },
                        password = true,
                    )
                    MdPrimaryButton(
                        "Save PACS connection",
                        savePacs.run,
                        Modifier.fillMaxWidth(),
                        enabled = baseUrl.trim().startsWith("http"),
                        loading = savePacs.running,
                    )
                }
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}

/* ── Radiology Report Templates (create + retire) ──────────────────────────── */

private val TEMPLATE_MODALITIES = listOf("xray", "ultrasound", "ct", "mri", "ecg", "mammography", "other")

@Composable
fun ReportTemplatesScreen(repo: DynamicRepository) {
    val remote = rememberRemote("imaging-templates") { repo.get("imaging/templates") }
    val scope = rememberCoroutineScope()

    var modality by remember { mutableStateOf("xray") }
    var name by remember { mutableStateOf("") }
    var findings by remember { mutableStateOf("") }
    var impression by remember { mutableStateOf("") }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    val createTemplate = rememberAction(onDone = remote.reload) {
        repo.post(
            "imaging/templates",
            buildJsonObject {
                put("modality", modality)
                put("name", name.trim())
                put("findings", findings.trim())
                put("impression", impression.trim())
            },
        ).map {
            name = ""; findings = ""; impression = ""
            "Report template saved."
        }
    }

    MdScreen {
        createTemplate.message?.let { MdBanner(it, if (createTemplate.failed) MdTone.Danger else MdTone.Success, onDismiss = createTemplate.clear) }
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdCard {
            MdCardHeader("New radiology report template")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                Text("Modality", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                MdChips(TEMPLATE_MODALITIES, modality, { modality = it }, labels = ::humanizeKey)
                MdField("Template name", name, { name = it }, placeholder = "e.g. Normal Chest X-Ray")
                MdField("Default findings", findings, { findings = it }, lines = 3)
                MdField("Default impression", impression, { impression = it }, lines = 2)
                MdPrimaryButton(
                    "Save template",
                    createTemplate.run,
                    Modifier.fillMaxWidth(),
                    enabled = name.trim().length >= 2 && findings.trim().isNotEmpty() && impression.trim().isNotEmpty(),
                    loading = createTemplate.running,
                )
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows(collection = "templates").filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Report templates", badge = { MdBadge("${rows.size}") })
                if (rows.isEmpty()) {
                    MdEmptyState("No report templates")
                } else {
                    rows.forEach { t ->
                        val id = t.firstText("id")
                        MdRow(
                            title = t.firstText("name") ?: "Template",
                            subtitle = listOfNotNull(t.firstText("modality")?.let(::humanizeKey), t.firstText("impression")).joinToString(" · "),
                            detail = {
                                Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                                    t.firstText("findings")?.let { MdKeyValue("Findings", it) }
                                    t.firstText("impression")?.let { MdKeyValue("Impression", it) }
                                    if (id != null) {
                                        MdConfirmButton(
                                            text = "Retire template",
                                            confirmTitle = "Retire ${t.firstText("name") ?: "template"}?",
                                            confirmBody = "Retired templates are hidden from new reports while keeping existing reports intact.",
                                            onConfirm = {
                                                scope.launch {
                                                    repo.patch("imaging/templates/$id", buildJsonObject { put("active", false) }).fold(
                                                        { banner = "Template retired."; bannerError = false; remote.reload() },
                                                        { banner = it.message ?: "Could not retire."; bannerError = true },
                                                    )
                                                }
                                            },
                                            modifier = Modifier.fillMaxWidth(),
                                        )
                                    }
                                }
                            },
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}

/* ── Physical Stock Counts (submit + two-person approve/reject) ────────────── */

@Composable
fun StockCountsScreen(repo: DynamicRepository) {
    val remote = rememberRemote("stock-counts") { repo.get("inventory/counts") }
    val invRemote = rememberRemote("stock-counts-inv") { repo.get("inventory") }
    val scope = rememberCoroutineScope()

    var selectedItemId by remember { mutableStateOf<String?>(null) }
    var countedQty by remember { mutableStateOf("") }
    var note by remember { mutableStateOf("") }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    val items = invRemote.data.findRows(collection = "items").filterIsInstance<JsonObject>()
    val activeItemId = selectedItemId ?: items.firstOrNull()?.firstText("id")

    val submitCount = rememberAction(onDone = remote.reload) {
        val iid = activeItemId ?: return@rememberAction Result.failure(IllegalArgumentException("Select an item first."))
        val qty = countedQty.trim().toIntOrNull()
            ?: return@rememberAction Result.failure(IllegalArgumentException("Enter a counted quantity."))
        repo.post(
            "inventory/counts",
            buildJsonObject {
                if (note.isNotBlank()) put("note", note.trim())
                put("lines", buildJsonArray {
                    addJsonObject {
                        put("itemId", iid)
                        put("countedQty", qty)
                    }
                })
            },
        ).map {
            countedQty = ""; note = ""
            "Physical stock count submitted for approval."
        }
    }

    MdScreen {
        submitCount.message?.let { MdBanner(it, if (submitCount.failed) MdTone.Danger else MdTone.Success, onDismiss = submitCount.clear) }
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdCard {
            MdCardHeader("Submit physical stock count")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                if (items.isEmpty()) {
                    Text("Add inventory items first before submitting a stock count.", fontSize = CcType.sm, color = MaterialTheme.colorScheme.onSurfaceVariant)
                } else {
                    Text("Item", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    MdChips(
                        options = items.mapNotNull { it.firstText("id") },
                        selected = activeItemId,
                        onSelect = { selectedItemId = it },
                        labels = { id ->
                            val i = items.firstOrNull { it.firstText("id") == id }
                            "${i?.firstText("name") ?: id} (sys: ${i?.firstText("quantity") ?: "0"})"
                        },
                    )
                    MdField("Counted quantity on shelf", countedQty, { countedQty = it }, numeric = true)
                    MdField("Note (optional)", note, { note = it })
                    MdPrimaryButton(
                        "Submit count",
                        submitCount.run,
                        Modifier.fillMaxWidth(),
                        enabled = activeItemId != null && countedQty.trim().toIntOrNull()?.let { it >= 0 } == true,
                        loading = submitCount.running,
                    )
                }
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val counts = remote.data.findRows(collection = "counts").filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Stock counts", badge = { MdBadge("${counts.size}") })
                if (counts.isEmpty()) {
                    MdEmptyState("No counts")
                } else {
                    counts.forEach { c ->
                        val id = c.firstText("id")
                        val status = c.firstText("status") ?: "submitted"
                        val lines = c.at("lines").list().filterIsInstance<JsonObject>()
                        MdRow(
                            title = "Count #${c.firstText("number") ?: ""} · ${c.firstText("countedByName") ?: ""}",
                            subtitle = listOfNotNull("${lines.size} item(s)", c.firstText("note")).joinToString(" · "),
                            meta = c.firstText("createdAt"),
                            badge = { MdBadge(humanizeKey(status), toneFor(status)) },
                            detail = {
                                Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                                    lines.forEach { l ->
                                        MdKeyValue(
                                            l.firstText("item.name") ?: "Item",
                                            "System ${l.int("systemQty") ?: 0} → Counted ${l.int("countedQty") ?: 0} (Δ ${l.int("variance") ?: 0})",
                                        )
                                    }
                                    if (status == "submitted" && id != null) {
                                        StockCountDecisionForm(
                                            onApprove = {
                                                scope.launch {
                                                    repo.post("inventory/counts/$id/approve").fold(
                                                        { banner = "Stock count approved and ledger updated."; bannerError = false; remote.reload(); invRemote.reload() },
                                                        { banner = it.message ?: "Approval failed."; bannerError = true },
                                                    )
                                                }
                                            },
                                            onReject = { reason ->
                                                scope.launch {
                                                    repo.post("inventory/counts/$id/reject", buildJsonObject { put("note", reason.trim()) }).fold(
                                                        { banner = "Stock count rejected."; bannerError = false; remote.reload() },
                                                        { banner = it.message ?: "Rejection failed."; bannerError = true },
                                                    )
                                                }
                                            },
                                        )
                                    }
                                }
                            },
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}

@Composable
private fun StockCountDecisionForm(onApprove: () -> Unit, onReject: (String) -> Unit) {
    var rejectNote by remember { mutableStateOf("") }
    Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
        MdConfirmButton(
            text = "Approve & post variance",
            confirmTitle = "Approve physical stock count?",
            confirmBody = "Adjusts inventory quantities through the stock ledger. Must be approved by someone other than the counter.",
            onConfirm = onApprove,
            modifier = Modifier.fillMaxWidth(),
        )
        MdField("Rejection reason (min 3 chars)", rejectNote, { rejectNote = it })
        MdGhostButton(
            "Reject count",
            onClick = { onReject(rejectNote); rejectNote = "" },
            enabled = rejectNote.trim().length >= 3,
            modifier = Modifier.fillMaxWidth(),
        )
    }
}

/* ── Purchase Requisitions (raise + two-person approve/reject) ─────────────── */

@Composable
fun RequisitionsScreen(repo: DynamicRepository) {
    val remote = rememberRemote("proc-requisitions") { repo.get("procurement/requisitions") }
    val invRemote = rememberRemote("proc-req-inv") { repo.get("inventory") }
    val scope = rememberCoroutineScope()

    var selectedItemId by remember { mutableStateOf<String?>(null) }
    var qtyStr by remember { mutableStateOf("") }
    var note by remember { mutableStateOf("") }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    val items = invRemote.data.findRows(collection = "items").filterIsInstance<JsonObject>()
    val activeItemId = selectedItemId ?: items.firstOrNull()?.firstText("id")

    val raiseReq = rememberAction(onDone = remote.reload) {
        val iid = activeItemId ?: return@rememberAction Result.failure(IllegalArgumentException("Select an item first."))
        val qty = qtyStr.trim().toIntOrNull()
            ?: return@rememberAction Result.failure(IllegalArgumentException("Enter a quantity to order."))
        repo.post(
            "procurement/requisitions",
            buildJsonObject {
                if (note.isNotBlank()) put("note", note.trim())
                put("lines", buildJsonArray {
                    addJsonObject {
                        put("itemId", iid)
                        put("quantity", qty)
                    }
                })
            },
        ).map {
            qtyStr = ""; note = ""
            "Purchase requisition raised."
        }
    }

    MdScreen {
        raiseReq.message?.let { MdBanner(it, if (raiseReq.failed) MdTone.Danger else MdTone.Success, onDismiss = raiseReq.clear) }
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdCard {
            MdCardHeader("Raise purchase requisition")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                if (items.isEmpty()) {
                    Text("Add inventory items first before raising a requisition.", fontSize = CcType.sm, color = MaterialTheme.colorScheme.onSurfaceVariant)
                } else {
                    Text("Item", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    MdChips(
                        options = items.mapNotNull { it.firstText("id") },
                        selected = activeItemId,
                        onSelect = { selectedItemId = it },
                        labels = { id ->
                            val i = items.firstOrNull { it.firstText("id") == id }
                            "${i?.firstText("name") ?: id} (${i?.firstText("quantity") ?: "0"})"
                        },
                    )
                    MdField("Quantity needed", qtyStr, { qtyStr = it }, numeric = true)
                    MdField("Justification / note (optional)", note, { note = it })
                    MdPrimaryButton(
                        "Submit requisition",
                        raiseReq.run,
                        Modifier.fillMaxWidth(),
                        enabled = activeItemId != null && (qtyStr.trim().toIntOrNull() ?: 0) >= 1,
                        loading = raiseReq.running,
                    )
                }
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows(collection = "requisitions").filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Requisitions", badge = { MdBadge("${rows.size}") })
                if (rows.isEmpty()) {
                    MdEmptyState("No requisitions")
                } else {
                    rows.forEach { r ->
                        val id = r.firstText("id")
                        val status = r.firstText("status") ?: "pending"
                        val lines = r.at("lines").list().filterIsInstance<JsonObject>()
                        MdRow(
                            title = "Req #${r.firstText("number") ?: ""} · ${r.firstText("requestedByName") ?: ""}",
                            subtitle = listOfNotNull("${lines.size} item(s)", r.firstText("note")).joinToString(" · "),
                            meta = r.firstText("createdAt"),
                            badge = { MdBadge(humanizeKey(status), toneFor(status)) },
                            detail = {
                                Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                                    lines.forEach { l ->
                                        MdKeyValue(l.firstText("item.name") ?: "Item", "Qty: ${l.int("quantity") ?: 0}")
                                    }
                                    if (status == "pending" && id != null) {
                                        Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2), modifier = Modifier.fillMaxWidth()) {
                                            MdConfirmButton(
                                                text = "Approve",
                                                confirmTitle = "Approve requisition?",
                                                confirmBody = "Allows purchasing to collect quotes or raise a PO. You cannot approve your own requisition.",
                                                onConfirm = {
                                                    scope.launch {
                                                        repo.post("procurement/requisitions/$id/approve").fold(
                                                            { banner = "Requisition approved."; bannerError = false; remote.reload() },
                                                            { banner = it.message ?: "Approval failed."; bannerError = true },
                                                        )
                                                    }
                                                },
                                                modifier = Modifier.weight(1f),
                                            )
                                            MdConfirmButton(
                                                text = "Reject",
                                                confirmTitle = "Reject requisition?",
                                                confirmBody = "Marks this requisition rejected.",
                                                onConfirm = {
                                                    scope.launch {
                                                        repo.post("procurement/requisitions/$id/reject").fold(
                                                            { banner = "Requisition rejected."; bannerError = false; remote.reload() },
                                                            { banner = it.message ?: "Rejection failed."; bannerError = true },
                                                        )
                                                    }
                                                },
                                                modifier = Modifier.weight(1f),
                                            )
                                        }
                                    }
                                }
                            },
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}
