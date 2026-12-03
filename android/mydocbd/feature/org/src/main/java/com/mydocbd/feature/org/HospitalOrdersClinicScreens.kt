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

/* ── Purchase Orders & Suppliers (add supplier + draft/issue/cancel/pay PO) ── */

private val PO_PAYMENT_METHODS = listOf("bank", "cash", "card", "bkash", "nagad", "rocket")

@Composable
fun PurchaseOrdersScreen(repo: DynamicRepository) {
    val ordersRemote = rememberRemote("proc-orders") { repo.get("procurement/orders") }
    val suppliersRemote = rememberRemote("proc-suppliers") { repo.get("procurement/suppliers") }
    val invRemote = rememberRemote("proc-po-inv") { repo.get("inventory") }
    val scope = rememberCoroutineScope()

    var supName by remember { mutableStateOf("") }
    var supContact by remember { mutableStateOf("") }
    var supPhone by remember { mutableStateOf("") }

    var selectedSupplierId by remember { mutableStateOf<String?>(null) }
    var selectedItemId by remember { mutableStateOf<String?>(null) }
    var qtyStr by remember { mutableStateOf("") }
    var unitCostStr by remember { mutableStateOf("") }
    var poNote by remember { mutableStateOf("") }

    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    val suppliers = suppliersRemote.data.findRows(collection = "suppliers").filterIsInstance<JsonObject>()
    val items = invRemote.data.findRows(collection = "items").filterIsInstance<JsonObject>()
    val activeSupplierId = selectedSupplierId ?: suppliers.firstOrNull()?.firstText("id")
    val activeItemId = selectedItemId ?: items.firstOrNull()?.firstText("id")

    val addSupplier = rememberAction(onDone = suppliersRemote.reload) {
        repo.post(
            "procurement/suppliers",
            buildJsonObject {
                put("name", supName.trim())
                if (supContact.isNotBlank()) put("contactPerson", supContact.trim())
                if (supPhone.isNotBlank()) put("phone", supPhone.trim())
            },
        ).map {
            supName = ""; supContact = ""; supPhone = ""
            "Supplier added."
        }
    }

    val createPo = rememberAction(onDone = ordersRemote.reload) {
        val sid = activeSupplierId ?: return@rememberAction Result.failure(IllegalArgumentException("Select a supplier first."))
        val iid = activeItemId ?: return@rememberAction Result.failure(IllegalArgumentException("Select an item first."))
        val qty = qtyStr.trim().toIntOrNull()
            ?: return@rememberAction Result.failure(IllegalArgumentException("Enter a valid quantity."))
        val cost = unitCostStr.trim().toIntOrNull()
            ?: return@rememberAction Result.failure(IllegalArgumentException("Enter unit cost in BDT."))
        repo.post(
            "procurement/orders",
            buildJsonObject {
                put("supplierId", sid)
                if (poNote.isNotBlank()) put("note", poNote.trim())
                put("lines", buildJsonArray {
                    addJsonObject {
                        put("itemId", iid)
                        put("quantity", qty)
                        put("unitCostBdt", cost)
                    }
                })
            },
        ).map {
            qtyStr = ""; unitCostStr = ""; poNote = ""
            "Draft purchase order created."
        }
    }

    MdScreen {
        addSupplier.message?.let { MdBanner(it, if (addSupplier.failed) MdTone.Danger else MdTone.Success, onDismiss = addSupplier.clear) }
        createPo.message?.let { MdBanner(it, if (createPo.failed) MdTone.Danger else MdTone.Success, onDismiss = createPo.clear) }
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdCard {
            MdCardHeader("New purchase order")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                if (suppliers.isEmpty() || items.isEmpty()) {
                    Text(
                        "Add at least one supplier below and one inventory item to raise a purchase order.",
                        fontSize = CcType.sm,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                } else {
                    Text("Supplier", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    MdChips(
                        options = suppliers.mapNotNull { it.firstText("id") },
                        selected = activeSupplierId,
                        onSelect = { selectedSupplierId = it },
                        labels = { id -> suppliers.firstOrNull { it.firstText("id") == id }?.firstText("name") ?: id },
                    )
                    Text("Item", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    MdChips(
                        options = items.mapNotNull { it.firstText("id") },
                        selected = activeItemId,
                        onSelect = { selectedItemId = it },
                        labels = { id -> items.firstOrNull { it.firstText("id") == id }?.firstText("name") ?: id },
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                        MdField("Quantity", qtyStr, { qtyStr = it }, Modifier.weight(1f), numeric = true)
                        MdField("Unit cost (BDT)", unitCostStr, { unitCostStr = it }, Modifier.weight(1f), numeric = true)
                    }
                    MdField("Note (optional)", poNote, { poNote = it })
                    MdPrimaryButton(
                        "Create draft PO",
                        createPo.run,
                        Modifier.fillMaxWidth(),
                        enabled = activeSupplierId != null && activeItemId != null && (qtyStr.trim().toIntOrNull() ?: 0) >= 1 && (unitCostStr.trim().toIntOrNull() ?: -1) >= 0,
                        loading = createPo.running,
                    )
                }
            }
        }

        MdCard {
            MdCardHeader("Add supplier", badge = { MdBadge("${suppliers.size}") })
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                MdField("Supplier name", supName, { supName = it }, placeholder = "e.g. Square Pharma Distributors")
                Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                    MdField("Contact person", supContact, { supContact = it }, Modifier.weight(1f))
                    MdField("Phone", supPhone, { supPhone = it }, Modifier.weight(1f))
                }
                MdGhostButton(
                    "Save supplier",
                    addSupplier.run,
                    Modifier.fillMaxWidth(),
                    enabled = supName.trim().length >= 2 && !addSupplier.running,
                )
            }
        }

        MdPageState(ordersRemote.loading, ordersRemote.error, onRetry = ordersRemote.reload) {
            val orders = ordersRemote.data.findRows(collection = "orders").filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Purchase orders", badge = { MdBadge("${orders.size}") })
                if (orders.isEmpty()) {
                    MdEmptyState("No purchase orders")
                } else {
                    orders.forEach { po ->
                        val id = po.firstText("id")
                        val status = po.firstText("status") ?: "draft"
                        val total = po.int("totalBdt") ?: 0
                        val received = po.int("receivedBdt") ?: 0
                        val paid = po.int("paidBdt") ?: 0
                        val outstanding = po.int("outstandingBdt") ?: 0
                        val lines = po.at("lines").list().filterIsInstance<JsonObject>()
                        MdRow(
                            title = "${po.firstText("number") ?: "PO"} · ${po.firstText("supplier.name") ?: "Supplier"}",
                            subtitle = listOfNotNull("${lines.size} line(s)", po.firstText("note")).joinToString(" · "),
                            meta = po.firstText("issuedAt") ?: po.firstText("createdAt"),
                            trailing = "৳$total",
                            badge = { MdBadge(humanizeKey(status), toneFor(status)) },
                            detail = {
                                Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                                    MdKeyValue("Total / Received", "৳$total / ৳$received")
                                    MdKeyValue("Paid / Outstanding", "৳$paid / ৳$outstanding")
                                    lines.forEach { l ->
                                        MdKeyValue(
                                            l.firstText("item.name") ?: l.firstText("itemId") ?: "Item",
                                            "${l.int("quantity") ?: 0} × ৳${l.int("unitCostBdt") ?: 0}",
                                        )
                                    }
                                    if (id != null) {
                                        if (status == "draft") {
                                            MdConfirmButton(
                                                text = "Issue PO to supplier",
                                                confirmTitle = "Issue purchase order?",
                                                confirmBody = "Moves this draft PO to issued so goods can be received against it.",
                                                onConfirm = {
                                                    scope.launch {
                                                        repo.post("procurement/orders/$id/issue").fold(
                                                            { banner = "Purchase order issued."; bannerError = false; ordersRemote.reload() },
                                                            { banner = it.message ?: "Could not issue PO."; bannerError = true },
                                                        )
                                                    }
                                                },
                                                modifier = Modifier.fillMaxWidth(),
                                            )
                                        }
                                        if ((status == "draft" || status == "issued") && received == 0) {
                                            MdConfirmButton(
                                                text = "Cancel PO",
                                                confirmTitle = "Cancel purchase order?",
                                                confirmBody = "Cancels this PO permanently.",
                                                onConfirm = {
                                                    scope.launch {
                                                        repo.post("procurement/orders/$id/cancel").fold(
                                                            { banner = "Purchase order cancelled."; bannerError = false; ordersRemote.reload() },
                                                            { banner = it.message ?: "Could not cancel PO."; bannerError = true },
                                                        )
                                                    }
                                                },
                                                modifier = Modifier.fillMaxWidth(),
                                            )
                                        }
                                        if (status != "cancelled" && outstanding > 0) {
                                            PoPaymentForm(
                                                outstandingBdt = outstanding,
                                                onPay = { amount, method, ref ->
                                                    scope.launch {
                                                        repo.post(
                                                            "procurement/orders/$id/payments",
                                                            buildJsonObject {
                                                                put("amountBdt", amount)
                                                                put("method", method)
                                                                if (ref.isNotBlank()) put("reference", ref.trim())
                                                            },
                                                        ).fold(
                                                            { banner = "Supplier payment of ৳$amount recorded."; bannerError = false; ordersRemote.reload() },
                                                            { banner = it.message ?: "Payment failed."; bannerError = true },
                                                        )
                                                    }
                                                },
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

@Composable
private fun PoPaymentForm(outstandingBdt: Int, onPay: (Int, String, String) -> Unit) {
    var amountStr by remember { mutableStateOf("$outstandingBdt") }
    var method by remember { mutableStateOf("bank") }
    var ref by remember { mutableStateOf("") }
    Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
        Text("Record supplier payment", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
        MdChips(PO_PAYMENT_METHODS, method, { method = it }, labels = ::humanizeKey)
        Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
            MdField("Amount (BDT)", amountStr, { amountStr = it }, Modifier.weight(1f), numeric = true)
            MdField("Reference", ref, { ref = it }, Modifier.weight(1f))
        }
        val amt = amountStr.trim().toIntOrNull() ?: 0
        MdConfirmButton(
            text = "Pay supplier ৳$amt",
            confirmTitle = "Record supplier payment?",
            confirmBody = "Records ৳$amt via ${humanizeKey(method)} and posts to the ledger.",
            onConfirm = { onPay(amt, method, ref); ref = "" },
            enabled = amt >= 1,
            modifier = Modifier.fillMaxWidth(),
        )
    }
}

/* ── Service Charges / Price List (add + search) ───────────────────────────── */

private val SERVICE_CATEGORIES = listOf("consultation", "procedure", "bed", "pharmacy", "other")

@Composable
fun ServiceChargesScreen(repo: DynamicRepository) {
    val remote = rememberRemote("billing-services") { repo.get("billing/services") }

    var code by remember { mutableStateOf("") }
    var name by remember { mutableStateOf("") }
    var category by remember { mutableStateOf("consultation") }
    var priceStr by remember { mutableStateOf("") }
    var query by remember { mutableStateOf("") }

    val addService = rememberAction(onDone = remote.reload) {
        val price = priceStr.trim().toIntOrNull()
            ?: return@rememberAction Result.failure(IllegalArgumentException("Enter price in BDT."))
        repo.post(
            "billing/services",
            buildJsonObject {
                put("code", code.trim().uppercase())
                put("name", name.trim())
                put("category", category)
                put("priceBdt", price)
            },
        ).map {
            code = ""; name = ""; priceStr = ""
            "Service charge saved."
        }
    }

    MdScreen {
        addService.message?.let { MdBanner(it, if (addService.failed) MdTone.Danger else MdTone.Success, onDismiss = addService.clear) }

        MdCard {
            MdCardHeader("Add service charge")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                Text("Category", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                MdChips(SERVICE_CATEGORIES, category, { category = it }, labels = ::humanizeKey)
                Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                    MdField("Code", code, { code = it }, Modifier.weight(1f), placeholder = "CONS-01")
                    MdField("Price (BDT)", priceStr, { priceStr = it }, Modifier.weight(1f), numeric = true)
                }
                MdField("Service name", name, { name = it }, placeholder = "e.g. Specialist Consultation")
                MdPrimaryButton(
                    "Save service",
                    addService.run,
                    Modifier.fillMaxWidth(),
                    enabled = code.trim().isNotEmpty() && name.trim().length >= 2 && (priceStr.trim().toIntOrNull() ?: -1) >= 0,
                    loading = addService.running,
                )
            }
        }

        MdSearchField(query, { query = it }, placeholder = "Search code, name or category")

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val all = remote.data.findRows().filterIsInstance<JsonObject>()
            val q = query.trim().lowercase()
            val rows = if (q.isEmpty()) all else all.filter { s ->
                listOfNotNull(s.firstText("code"), s.firstText("name"), s.firstText("category"))
                    .any { it.lowercase().contains(q) }
            }
            MdCard {
                MdCardHeader("Service price list", badge = { MdBadge("${rows.size}") })
                if (rows.isEmpty()) {
                    MdEmptyState("No services priced")
                } else {
                    rows.forEach { s ->
                        MdRow(
                            title = s.firstText("name") ?: "Service",
                            subtitle = listOfNotNull(s.firstText("code"), s.firstText("category")?.let(::humanizeKey)).joinToString(" · "),
                            trailing = "৳${s.int("priceBdt") ?: 0}",
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}

/* ── Appointment Requests (approve + decline) ──────────────────────────────── */

@Composable
fun AppointmentRequestsScreen(repo: DynamicRepository) {
    val remote = rememberRemote("appt-requests") { repo.get("appointments/requests") }
    val scope = rememberCoroutineScope()

    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    MdScreen {
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows().filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Pending appointment requests", badge = { MdBadge("${rows.size}", if (rows.isNotEmpty()) MdTone.Warning else MdTone.Neutral) })
                if (rows.isEmpty()) {
                    MdEmptyState("No requests waiting", "Online and desk booking requests appear here for confirmation.")
                } else {
                    rows.forEach { r ->
                        val id = r.firstText("id")
                        MdRow(
                            title = r.firstText("name") ?: "Patient",
                            subtitle = listOfNotNull(r.firstText("ageMeta"), r.firstText("reason"), r.firstText("initialDiagnosis")).joinToString(" · "),
                            meta = listOfNotNull(r.firstText("slot"), r.firstText("source")?.let { "via $it" }).joinToString(" · "),
                            badge = { MdBadge("Pending", MdTone.Warning) },
                            detail = {
                                Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                                    r.firstText("reason")?.let { MdKeyValue("Reason", it) }
                                    r.firstText("initialDiagnosis")?.let { MdKeyValue("Initial note", it) }
                                    r.firstText("slot")?.let { MdKeyValue("Preferred slot", it) }
                                    if (id != null) {
                                        Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2), modifier = Modifier.fillMaxWidth()) {
                                            MdConfirmButton(
                                                text = "Approve",
                                                confirmTitle = "Confirm appointment?",
                                                confirmBody = "Books the slot, notifies the patient, and sends confirmation SMS.",
                                                onConfirm = {
                                                    scope.launch {
                                                        repo.post("appointments/requests/$id/approve").fold(
                                                            { banner = "Appointment confirmed."; bannerError = false; remote.reload() },
                                                            { banner = it.message ?: "Could not approve."; bannerError = true },
                                                        )
                                                    }
                                                },
                                                modifier = Modifier.weight(1f),
                                            )
                                            MdConfirmButton(
                                                text = "Decline",
                                                confirmTitle = "Decline request?",
                                                confirmBody = "Marks this appointment request declined.",
                                                onConfirm = {
                                                    scope.launch {
                                                        repo.post("appointments/requests/$id/decline").fold(
                                                            { banner = "Request declined."; bannerError = false; remote.reload() },
                                                            { banner = it.message ?: "Could not decline."; bannerError = true },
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

/* ── Prescription Refill Requests (approve into draft + decline) ───────────── */

@Composable
fun RefillRequestsScreen(repo: DynamicRepository) {
    val remote = rememberRemote("rx-refills") { repo.get("refills") }
    val scope = rememberCoroutineScope()

    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    MdScreen {
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows().filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Pending refill requests", badge = { MdBadge("${rows.size}", if (rows.isNotEmpty()) MdTone.Warning else MdTone.Neutral) })
                if (rows.isEmpty()) {
                    MdEmptyState("No refill requests", "Patient prescription refill requests appear here for review.")
                } else {
                    rows.forEach { r ->
                        val id = r.firstText("id")
                        MdRow(
                            title = r.firstText("patientName") ?: "Patient",
                            subtitle = listOfNotNull(r.firstText("patientPhone"), r.firstText("note")).joinToString(" · "),
                            meta = r.firstText("createdAt"),
                            badge = { MdBadge("Pending", MdTone.Warning) },
                            detail = {
                                Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                                    r.firstText("patientPhone")?.let { MdKeyValue("Phone", it) }
                                    r.firstText("note")?.let { MdKeyValue("Patient note", it) }
                                    if (id != null) {
                                        Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2), modifier = Modifier.fillMaxWidth()) {
                                            MdConfirmButton(
                                                text = "Approve refill",
                                                confirmTitle = "Approve prescription refill?",
                                                confirmBody = "Clones the previous prescription into a fresh draft for review and notifies the patient.",
                                                onConfirm = {
                                                    scope.launch {
                                                        repo.post("refills/$id/approve").fold(
                                                            { banner = "Refill approved and draft prescription created."; bannerError = false; remote.reload() },
                                                            { banner = it.message ?: "Could not approve refill."; bannerError = true },
                                                        )
                                                    }
                                                },
                                                modifier = Modifier.weight(1f),
                                            )
                                            MdConfirmButton(
                                                text = "Decline",
                                                confirmTitle = "Decline refill request?",
                                                confirmBody = "Notifies the patient to book a visit for a new prescription.",
                                                onConfirm = {
                                                    scope.launch {
                                                        repo.post("refills/$id/decline").fold(
                                                            { banner = "Refill request declined."; bannerError = false; remote.reload() },
                                                            { banner = it.message ?: "Could not decline refill."; bannerError = true },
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
