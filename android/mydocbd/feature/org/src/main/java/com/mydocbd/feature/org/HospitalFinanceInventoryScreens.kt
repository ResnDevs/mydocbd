package com.mydocbd.feature.org

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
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

/* ── Invoices & Payments (create + record payment + void) ──────────────────── */

private val INVOICE_FILTERS = listOf("due", "all", "paid", "void")
private val PAYMENT_METHODS = listOf("cash", "bkash", "nagad", "rocket", "card", "other")

@Composable
fun InvoicesDueScreen(repo: DynamicRepository) {
    var filter by remember { mutableStateOf("due") }
    val remote = rememberRemote("invoices-$filter") {
        val path = if (filter == "all") "invoices" else "invoices?status=$filter"
        repo.get(path)
    }
    val patientsRemote = rememberRemote("inv-patients") { repo.get("patients") }
    val servicesRemote = rememberRemote("inv-services") { repo.get("billing/services") }
    val scope = rememberCoroutineScope()

    var patientSearch by remember { mutableStateOf("") }
    var selectedPatientId by remember { mutableStateOf<String?>(null) }
    var lineDesc by remember { mutableStateOf("") }
    var lineQty by remember { mutableStateOf("1") }
    var linePrice by remember { mutableStateOf("") }
    var discount by remember { mutableStateOf("0") }
    var note by remember { mutableStateOf("") }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    val allPatients = patientsRemote.data.findRows().filterIsInstance<JsonObject>()
    val q = patientSearch.trim().lowercase()
    val matchedPatients = remember(allPatients, q) {
        (if (q.isEmpty()) allPatients else allPatients.filter { p ->
            listOfNotNull(p.firstText("name"), p.firstText("phone"), p.firstText("id"))
                .joinToString(" ").lowercase().contains(q)
        }).take(12)
    }
    val activePatientId = selectedPatientId ?: matchedPatients.firstOrNull()?.firstText("id")
    val services = servicesRemote.data.findRows().filterIsInstance<JsonObject>()

    val createInvoice = rememberAction(onDone = remote.reload) {
        val pid = activePatientId ?: return@rememberAction Result.failure(IllegalArgumentException("Select a patient first."))
        val qty = lineQty.trim().toIntOrNull()?.coerceAtLeast(1) ?: 1
        val unitPrice = linePrice.trim().toIntOrNull()
            ?: return@rememberAction Result.failure(IllegalArgumentException("Enter a unit price in BDT."))
        val disc = discount.trim().toIntOrNull() ?: 0
        repo.post(
            "invoices",
            buildJsonObject {
                put("patientId", pid)
                put("discountBdt", disc)
                if (note.isNotBlank()) put("note", note.trim())
                put("lines", buildJsonArray {
                    addJsonObject {
                        put("description", lineDesc.trim())
                        put("qty", qty)
                        put("unitPriceBdt", unitPrice)
                    }
                })
            },
        ).map { res ->
            lineDesc = ""; lineQty = "1"; linePrice = ""; discount = "0"; note = ""
            "Invoice ${res.firstText("number") ?: ""} created."
        }
    }

    MdScreen {
        createInvoice.message?.let { MdBanner(it, if (createInvoice.failed) MdTone.Danger else MdTone.Success, onDismiss = createInvoice.clear) }
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdCard {
            MdCardHeader("New invoice")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                MdSearchField(patientSearch, { patientSearch = it }, placeholder = "Search patient by name or phone")
                if (matchedPatients.isNotEmpty()) {
                    MdChips(
                        options = matchedPatients.mapNotNull { it.firstText("id") },
                        selected = activePatientId,
                        onSelect = { selectedPatientId = it },
                        labels = { pid -> matchedPatients.firstOrNull { it.firstText("id") == pid }?.firstText("name") ?: pid },
                    )
                }
                if (services.isNotEmpty()) {
                    Text("Quick-fill from price list", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    MdChips(
                        options = services.mapNotNull { it.firstText("id") },
                        selected = null,
                        onSelect = { sid ->
                            val svc = services.firstOrNull { it.firstText("id") == sid }
                            if (svc != null) {
                                lineDesc = svc.firstText("name") ?: ""
                                linePrice = svc.firstText("priceBdt") ?: "0"
                            }
                        },
                        labels = { sid ->
                            val svc = services.firstOrNull { it.firstText("id") == sid }
                            "${svc?.firstText("name") ?: sid} (৳${svc?.firstText("priceBdt") ?: "0"})"
                        },
                    )
                }
                MdField("Description", lineDesc, { lineDesc = it }, placeholder = "e.g. Consultation fee")
                Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2), modifier = Modifier.fillMaxWidth()) {
                    MdField("Qty", lineQty, { lineQty = it }, Modifier.weight(1f), numeric = true)
                    MdField("Unit price (BDT)", linePrice, { linePrice = it }, Modifier.weight(1f), numeric = true)
                }
                MdField("Discount (BDT)", discount, { discount = it }, numeric = true)
                MdField("Note (optional)", note, { note = it })
                MdPrimaryButton(
                    "Issue invoice",
                    createInvoice.run,
                    Modifier.fillMaxWidth(),
                    enabled = activePatientId != null && lineDesc.trim().isNotEmpty() && linePrice.trim().toIntOrNull() != null,
                    loading = createInvoice.running,
                )
            }
        }

        MdChips(INVOICE_FILTERS, filter, { filter = it }, labels = ::humanizeKey)

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows().filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Invoices", badge = { MdBadge("${rows.size}") })
                if (rows.isEmpty()) {
                    MdEmptyState("No invoices in this view")
                } else {
                    rows.forEach { inv ->
                        val id = inv.firstText("id")
                        val status = inv.firstText("status") ?: "issued"
                        val total = inv.int("totalBdt") ?: 0
                        val paid = inv.int("paidBdt") ?: 0
                        val due = inv.int("dueBdt") ?: (total - paid).coerceAtLeast(0)
                        MdRow(
                            title = inv.firstText("number") ?: "Invoice",
                            subtitle = listOfNotNull(inv.firstText("patient.name"), "Total ৳$total · Paid ৳$paid").joinToString(" · "),
                            meta = inv.firstText("createdAt"),
                            trailing = if (due > 0) "Due ৳$due" else "৳$total",
                            badge = { MdBadge(humanizeKey(status), toneFor(status)) },
                            detail = {
                                if (id != null) {
                                    InvoiceRowActions(
                                        status = status,
                                        dueBdt = due,
                                        paidBdt = paid,
                                        onPay = { amount, method, ref ->
                                            scope.launch {
                                                repo.post(
                                                    "invoices/$id/payments",
                                                    buildJsonObject {
                                                        put("amountBdt", amount)
                                                        put("method", method)
                                                        if (ref.isNotBlank()) put("reference", ref.trim())
                                                    },
                                                ).fold(
                                                    { banner = "Recorded ৳$amount ($method)."; bannerError = false; remote.reload() },
                                                    { banner = it.message ?: "Payment failed."; bannerError = true },
                                                )
                                            }
                                        },
                                        onVoid = { reason ->
                                            scope.launch {
                                                repo.post(
                                                    "invoices/$id/void",
                                                    buildJsonObject { put("reason", reason.trim()) },
                                                ).fold(
                                                    { banner = "Invoice voided."; bannerError = false; remote.reload() },
                                                    { banner = it.message ?: "Void failed."; bannerError = true },
                                                )
                                            }
                                        },
                                    )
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
private fun InvoiceRowActions(
    status: String,
    dueBdt: Int,
    paidBdt: Int,
    onPay: (Int, String, String) -> Unit,
    onVoid: (String) -> Unit,
) {
    var amountStr by remember(dueBdt) { mutableStateOf(if (dueBdt > 0) "$dueBdt" else "") }
    var method by remember { mutableStateOf("cash") }
    var ref by remember { mutableStateOf("") }
    var voidReason by remember { mutableStateOf("") }

    Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
        if (dueBdt > 0 && status != "void") {
            Text("Take payment", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
            MdChips(PAYMENT_METHODS, method, { method = it }, labels = ::humanizeKey)
            MdField("Amount (BDT)", amountStr, { amountStr = it }, numeric = true)
            MdField("Reference / TxID (optional)", ref, { ref = it })
            val amt = amountStr.trim().toIntOrNull()
            MdPrimaryButton(
                "Record payment",
                { if (amt != null && amt > 0) onPay(amt, method, ref) },
                Modifier.fillMaxWidth(),
                enabled = amt != null && amt in 1..dueBdt,
            )
        }
        if (paidBdt == 0 && status != "void") {
            MdField("Void reason (min 3 chars)", voidReason, { voidReason = it })
            MdConfirmButton(
                text = "Void invoice",
                confirmTitle = "Void this unpaid invoice?",
                confirmBody = "Voiding is permanent and recorded in the audit log.",
                onConfirm = { onVoid(voidReason); voidReason = "" },
                enabled = voidReason.trim().length >= 3,
                modifier = Modifier.fillMaxWidth(),
            )
        }
    }
}

/* ── Pharmacy Orders (queue + prepare + ready + dispense) ──────────────────── */

private val PHARMACY_FILTERS = listOf("open", "dispensed", "all")

@Composable
fun PharmacyOrdersScreen(repo: DynamicRepository) {
    val remote = rememberRemote("pharmacy-orders") { repo.get("pharmacy/orders") }
    val scope = rememberCoroutineScope()
    var filter by remember { mutableStateOf("open") }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    MdScreen {
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }
        MdChips(PHARMACY_FILTERS, filter, { filter = it }, labels = ::humanizeKey)

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val allRows = remote.data.findRows(collection = "items").filterIsInstance<JsonObject>()
            val rows = when (filter) {
                "open" -> allRows.filter { it.firstText("status") !in setOf("dispensed", "cancelled") }
                "dispensed" -> allRows.filter { it.firstText("status") == "dispensed" }
                else -> allRows
            }
            MdCard {
                MdCardHeader("Pharmacy orders", badge = { MdBadge("${rows.size}") })
                if (rows.isEmpty()) {
                    MdEmptyState("No pharmacy orders")
                } else {
                    rows.forEach { o ->
                        val id = o.firstText("id")
                        val status = o.firstText("status") ?: "pending"
                        val lines = o.at("lines").list().filterIsInstance<JsonObject>()
                        MdRow(
                            title = o.firstText("patientName", "patient.name") ?: "Patient",
                            subtitle = listOfNotNull(o.firstText("dx"), "${lines.size} medicine(s)").joinToString(" · "),
                            meta = o.firstText("createdAt"),
                            badge = { MdBadge(humanizeKey(status), toneFor(status)) },
                            detail = {
                                Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                                    lines.forEach { l ->
                                        MdKeyValue(
                                            l.firstText("name") ?: "Medicine",
                                            listOfNotNull(l.firstText("dose"), l.firstText("duration")).joinToString(" · "),
                                        )
                                    }
                                    if (id != null && status !in setOf("dispensed", "cancelled")) {
                                        Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2), modifier = Modifier.fillMaxWidth()) {
                                            if (status == "pending") {
                                                MdGhostButton("Preparing", {
                                                    scope.launch {
                                                        repo.patch("pharmacy/orders/$id", buildJsonObject { put("status", "preparing") }).fold(
                                                            { banner = "Marked preparing."; bannerError = false; remote.reload() },
                                                            { banner = it.message ?: "Update failed."; bannerError = true },
                                                        )
                                                    }
                                                }, Modifier.weight(1f))
                                            }
                                            if (status != "ready") {
                                                MdGhostButton("Mark ready", {
                                                    scope.launch {
                                                        repo.patch("pharmacy/orders/$id", buildJsonObject { put("status", "ready") }).fold(
                                                            { banner = "Patient notified: ready for pickup."; bannerError = false; remote.reload() },
                                                            { banner = it.message ?: "Update failed."; bannerError = true },
                                                        )
                                                    }
                                                }, Modifier.weight(1f))
                                            }
                                        }
                                        MdConfirmButton(
                                            text = "Dispense order",
                                            confirmTitle = "Mark medicines dispensed?",
                                            confirmBody = "This finalises the pharmacy order and notifies the patient.",
                                            onConfirm = {
                                                scope.launch {
                                                    repo.post("pharmacy/orders/$id/dispense", buildJsonObject {}).fold(
                                                        { banner = "Order dispensed."; bannerError = false; remote.reload() },
                                                        { banner = it.message ?: "Dispense failed."; bannerError = true },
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

/* ── Inventory & Stores (add item + stock adjustment) ──────────────────────── */

@Composable
fun InventoryScreen(repo: DynamicRepository) {
    val remote = rememberRemote("inventory-items") { repo.get("inventory") }
    val scope = rememberCoroutineScope()

    var name by remember { mutableStateOf("") }
    var generic by remember { mutableStateOf("") }
    var qty by remember { mutableStateOf("0") }
    var unit by remember { mutableStateOf("pcs") }
    var reorderAt by remember { mutableStateOf("10") }
    var search by remember { mutableStateOf("") }
    var lowOnly by remember { mutableStateOf(false) }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    val addItem = rememberAction(onDone = remote.reload) {
        repo.post(
            "inventory",
            buildJsonObject {
                put("name", name.trim())
                if (generic.isNotBlank()) put("generic", generic.trim())
                put("quantity", qty.trim().toIntOrNull() ?: 0)
                put("unit", unit.trim().ifBlank { "pcs" })
                put("reorderAt", reorderAt.trim().toIntOrNull() ?: 10)
            },
        ).map {
            name = ""; generic = ""; qty = "0"
            "Stock item added."
        }
    }

    MdScreen {
        addItem.message?.let { MdBanner(it, if (addItem.failed) MdTone.Danger else MdTone.Success, onDismiss = addItem.clear) }
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdCard {
            MdCardHeader("Add stock item")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                MdField("Item name", name, { name = it }, placeholder = "e.g. Napa 500mg / IV Cannula 20G")
                MdField("Generic / category (optional)", generic, { generic = it })
                Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2), modifier = Modifier.fillMaxWidth()) {
                    MdField("Opening qty", qty, { qty = it }, Modifier.weight(1f), numeric = true)
                    MdField("Unit", unit, { unit = it }, Modifier.weight(1f), placeholder = "pcs / box")
                    MdField("Reorder at", reorderAt, { reorderAt = it }, Modifier.weight(1f), numeric = true)
                }
                MdPrimaryButton(
                    "Add to inventory",
                    addItem.run,
                    Modifier.fillMaxWidth(),
                    enabled = name.trim().isNotEmpty(),
                    loading = addItem.running,
                )
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val allRows = remote.data.findRows(collection = "items").filterIsInstance<JsonObject>()
            val q = search.trim().lowercase()
            val rows = allRows.filter { item ->
                (!lowOnly || item.bool("low") == true) &&
                    (q.isEmpty() || listOfNotNull(item.firstText("name"), item.firstText("generic"), item.firstText("sku")).joinToString(" ").lowercase().contains(q))
            }
            MdCard {
                MdCardHeader("Inventory", badge = { MdBadge("${rows.size}") })
                Column(Modifier.padding(horizontal = CcSpace.s4, vertical = CcSpace.s3), verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                    MdSearchField(search, { search = it }, placeholder = "Search item, generic or SKU")
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("Low stock only", fontSize = CcType.sm, modifier = Modifier.weight(1f))
                        Switch(checked = lowOnly, onCheckedChange = { lowOnly = it })
                    }
                }
                if (rows.isEmpty()) {
                    MdEmptyState("No matching stock items")
                } else {
                    rows.forEach { item ->
                        val id = item.firstText("id")
                        val low = item.bool("low") == true
                        val controlled = item.bool("controlled") == true
                        MdRow(
                            title = item.firstText("name") ?: "Item",
                            subtitle = listOfNotNull(item.firstText("generic"), "Reorder at ${item.firstText("reorderAt") ?: "0"}").joinToString(" · "),
                            trailing = "${item.firstText("quantity") ?: "0"} ${item.firstText("unit") ?: ""}",
                            badge = when {
                                controlled -> ({ MdBadge("Controlled", MdTone.Info) })
                                low -> ({ MdBadge("Low", MdTone.Danger) })
                                else -> null
                            },
                            detail = {
                                if (id != null && !controlled) {
                                    StockAdjustForm { delta, reason ->
                                        scope.launch {
                                            repo.post(
                                                "inventory/$id/movements",
                                                buildJsonObject {
                                                    put("delta", delta)
                                                    put("reason", reason.trim())
                                                },
                                            ).fold(
                                                { banner = "Stock adjusted by $delta."; bannerError = false; remote.reload() },
                                                { banner = it.message ?: "Adjustment failed."; bannerError = true },
                                            )
                                        }
                                    }
                                } else if (controlled) {
                                    Text(
                                        "Controlled drugs are adjusted only via two-person approved stock counts.",
                                        fontSize = CcType.xs,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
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
private fun StockAdjustForm(onAdjust: (Int, String) -> Unit) {
    var deltaStr by remember { mutableStateOf("") }
    var reason by remember { mutableStateOf("") }
    val delta = deltaStr.trim().toIntOrNull()

    Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
        MdField("Change (+/- quantity)", deltaStr, { deltaStr = it }, placeholder = "e.g. 20 or -5")
        MdField("Reason (min 3 chars)", reason, { reason = it }, placeholder = "e.g. New delivery / Breakage")
        MdPrimaryButton(
            "Record movement",
            { if (delta != null && delta != 0) { onAdjust(delta, reason); deltaStr = ""; reason = "" } },
            Modifier.fillMaxWidth(),
            enabled = delta != null && delta != 0 && reason.trim().length >= 3,
        )
    }
}

/* ── Lab Test Catalogue (add + search) ─────────────────────────────────────── */

@Composable
fun LabTestsScreen(repo: DynamicRepository) {
    val remote = rememberRemote("lab-tests") { repo.get("lab/tests") }
    var code by remember { mutableStateOf("") }
    var name by remember { mutableStateOf("") }
    var department by remember { mutableStateOf("Biochemistry") }
    var specimen by remember { mutableStateOf("Blood") }
    var unit by remember { mutableStateOf("") }
    var priceBdt by remember { mutableStateOf("") }
    var search by remember { mutableStateOf("") }

    val addTest = rememberAction(onDone = remote.reload) {
        repo.post(
            "lab/tests",
            buildJsonObject {
                put("code", code.trim().uppercase())
                put("name", name.trim())
                put("department", department.trim().ifBlank { "General" })
                if (specimen.isNotBlank()) put("specimen", specimen.trim())
                if (unit.isNotBlank()) put("unit", unit.trim())
                put("priceBdt", priceBdt.trim().toIntOrNull() ?: 0)
            },
        ).map {
            code = ""; name = ""; unit = ""; priceBdt = ""
            "Lab test added to catalogue."
        }
    }

    MdScreen {
        addTest.message?.let { MdBanner(it, if (addTest.failed) MdTone.Danger else MdTone.Success, onDismiss = addTest.clear) }

        MdCard {
            MdCardHeader("Add lab test")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2), modifier = Modifier.fillMaxWidth()) {
                    MdField("Code", code, { code = it }, Modifier.weight(1f), placeholder = "CBC")
                    MdField("Price (BDT)", priceBdt, { priceBdt = it }, Modifier.weight(1f), numeric = true)
                }
                MdField("Test name", name, { name = it }, placeholder = "Complete Blood Count")
                Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2), modifier = Modifier.fillMaxWidth()) {
                    MdField("Department", department, { department = it }, Modifier.weight(1f))
                    MdField("Specimen", specimen, { specimen = it }, Modifier.weight(1f))
                }
                MdField("Unit (optional)", unit, { unit = it }, placeholder = "mg/dL, g/dL, %")
                MdPrimaryButton(
                    "Add lab test",
                    addTest.run,
                    Modifier.fillMaxWidth(),
                    enabled = code.trim().isNotEmpty() && name.trim().length >= 2,
                    loading = addTest.running,
                )
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val allRows = remote.data.findRows().filterIsInstance<JsonObject>()
            val q = search.trim().lowercase()
            val rows = if (q.isEmpty()) allRows else allRows.filter { t ->
                listOfNotNull(t.firstText("name"), t.firstText("code"), t.firstText("department"))
                    .joinToString(" ").lowercase().contains(q)
            }
            MdCard {
                MdCardHeader("Test catalogue", badge = { MdBadge("${rows.size}") })
                Column(Modifier.padding(horizontal = CcSpace.s4, vertical = CcSpace.s3)) {
                    MdSearchField(search, { search = it }, placeholder = "Search test name or code")
                }
                if (rows.isEmpty()) {
                    MdEmptyState("Catalogue is empty")
                } else {
                    rows.forEach { t ->
                        MdRow(
                            title = t.firstText("name") ?: "Test",
                            subtitle = listOfNotNull(t.firstText("code"), t.firstText("department"), t.firstText("specimen")).joinToString(" · "),
                            meta = t.firstText("tatHours")?.let { "TAT: ${it}h" },
                            trailing = t.firstText("priceBdt")?.let { "৳$it" },
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}
