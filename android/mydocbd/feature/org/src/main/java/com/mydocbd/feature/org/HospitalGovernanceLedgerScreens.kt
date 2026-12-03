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
import java.time.LocalDate
import java.time.YearMonth

/* ── Stock Transfers (transfer between inventory items) ────────────────────── */

@Composable
fun StockTransfersScreen(repo: DynamicRepository) {
    val remote = rememberRemote("stock-transfers") { repo.get("inventory/transfers") }
    val invRemote = rememberRemote("stock-transfers-inv") { repo.get("inventory") }

    var fromId by remember { mutableStateOf<String?>(null) }
    var toId by remember { mutableStateOf<String?>(null) }
    var qtyStr by remember { mutableStateOf("") }
    var note by remember { mutableStateOf("") }

    val items = invRemote.data.findRows(collection = "items").filterIsInstance<JsonObject>()
    val activeFromId = fromId ?: items.firstOrNull()?.firstText("id")
    val activeToId = toId ?: items.firstOrNull { it.firstText("id") != activeFromId }?.firstText("id")

    val transfer = rememberAction(onDone = { remote.reload(); invRemote.reload() }) {
        val f = activeFromId ?: return@rememberAction Result.failure(IllegalArgumentException("Select source item."))
        val t = activeToId ?: return@rememberAction Result.failure(IllegalArgumentException("Select destination item."))
        val q = qtyStr.trim().toIntOrNull()
            ?: return@rememberAction Result.failure(IllegalArgumentException("Enter a whole quantity."))
        repo.post(
            "inventory/transfers",
            buildJsonObject {
                put("fromItemId", f)
                put("toItemId", t)
                put("quantity", q)
                if (note.isNotBlank()) put("note", note.trim())
            },
        ).map {
            qtyStr = ""; note = ""
            "Stock transferred."
        }
    }

    MdScreen {
        transfer.message?.let { MdBanner(it, if (transfer.failed) MdTone.Danger else MdTone.Success, onDismiss = transfer.clear) }

        MdCard {
            MdCardHeader("Transfer stock")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                if (items.size < 2) {
                    Text("Add at least two inventory items to record a transfer.", fontSize = CcType.sm, color = MaterialTheme.colorScheme.onSurfaceVariant)
                } else {
                    Text("From item", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    MdChips(
                        options = items.mapNotNull { it.firstText("id") },
                        selected = activeFromId,
                        onSelect = { fromId = it },
                        labels = { id ->
                            val i = items.firstOrNull { it.firstText("id") == id }
                            "${i?.firstText("name") ?: id} (${i?.firstText("quantity") ?: "0"})"
                        },
                    )
                    Text("To item", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    MdChips(
                        options = items.mapNotNull { it.firstText("id") }.filter { it != activeFromId },
                        selected = activeToId,
                        onSelect = { toId = it },
                        labels = { id ->
                            val i = items.firstOrNull { it.firstText("id") == id }
                            "${i?.firstText("name") ?: id} (${i?.firstText("quantity") ?: "0"})"
                        },
                    )
                    MdField("Quantity", qtyStr, { qtyStr = it }, numeric = true)
                    MdField("Note (optional)", note, { note = it })
                    MdPrimaryButton(
                        "Transfer stock",
                        transfer.run,
                        Modifier.fillMaxWidth(),
                        enabled = activeFromId != null && activeToId != null && activeFromId != activeToId && (qtyStr.trim().toIntOrNull() ?: 0) >= 1,
                        loading = transfer.running,
                    )
                }
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows(collection = "transfers").filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Recent stock transfers", badge = { MdBadge("${rows.size}") })
                if (rows.isEmpty()) {
                    MdEmptyState("No stock transfers")
                } else {
                    rows.forEach { t ->
                        MdRow(
                            title = "${t.firstText("from.name", "fromItem.name") ?: "Item"} → ${t.firstText("to.name", "toItem.name") ?: "Item"}",
                            subtitle = listOfNotNull(t.firstText("movedByName"), t.firstText("note")).joinToString(" · ").ifBlank { null },
                            meta = t.firstText("at", "createdAt"),
                            trailing = t.firstText("quantity"),
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}

/* ── HR Payroll Runs (prepare + recalculate + approve) ─────────────────────── */

@Composable
fun PayrollRunsScreen(repo: DynamicRepository) {
    val remote = rememberRemote("hr-payroll-runs") { repo.get("hr/payroll/runs") }
    val scope = rememberCoroutineScope()

    var period by remember { mutableStateOf(YearMonth.now().toString()) }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    val prepare = rememberAction(onDone = remote.reload) {
        repo.post("hr/payroll/runs", buildJsonObject { put("period", period.trim()) }).map {
            "Payroll draft prepared for $period."
        }
    }

    MdScreen {
        prepare.message?.let { MdBanner(it, if (prepare.failed) MdTone.Danger else MdTone.Success, onDismiss = prepare.clear) }
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdCard {
            MdCardHeader("Prepare monthly payroll")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                MdField("Payroll month (YYYY-MM)", period, { period = it }, placeholder = "2026-12")
                MdPrimaryButton(
                    "Prepare payroll draft",
                    prepare.run,
                    Modifier.fillMaxWidth(),
                    enabled = Regex("^\\d{4}-(0[1-9]|1[0-2])$").matches(period.trim()),
                    loading = prepare.running,
                )
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows(collection = "runs").filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Payroll runs", badge = { MdBadge("${rows.size}") })
                if (rows.isEmpty()) {
                    MdEmptyState("No payroll prepared")
                } else {
                    rows.forEach { r ->
                        val id = r.firstText("id")
                        val status = r.firstText("status") ?: "draft"
                        val p = r.firstText("period") ?: "Month"
                        MdRow(
                            title = p,
                            subtitle = listOfNotNull(
                                r.firstText("preparedByName")?.let { "Prepared by $it" },
                                r.firstText("approvedByName")?.let { "Approved by $it" },
                            ).joinToString(" · ").ifBlank { null },
                            meta = "Gross ৳${r.int("grossBdt") ?: 0} · PF ৳${r.int("pfBdt") ?: 0} · Tax ৳${r.int("taxBdt") ?: 0} · Loan ৳${r.int("loanBdt") ?: 0}",
                            trailing = "Net ৳${r.int("netBdt") ?: 0}",
                            badge = { MdBadge(humanizeKey(status), toneFor(status)) },
                            detail = if (status == "draft" && id != null) {
                                {
                                    Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2), modifier = Modifier.fillMaxWidth()) {
                                        MdGhostButton("Recalculate", {
                                            scope.launch {
                                                repo.post("hr/payroll/runs/$id/recalculate").fold(
                                                    { banner = "Draft recalculated for $p."; bannerError = false; remote.reload() },
                                                    { banner = it.message ?: "Recalculate failed."; bannerError = true },
                                                )
                                            }
                                        }, Modifier.weight(1f))
                                        MdConfirmButton(
                                            text = "Approve & post",
                                            confirmTitle = "Approve payroll for $p?",
                                            confirmBody = "Posts salary and gratuity entries to the general ledger and freezes attendance/leave for $p. Must be approved by someone other than the preparer.",
                                            onConfirm = {
                                                scope.launch {
                                                    repo.post("hr/payroll/runs/$id/approve").fold(
                                                        { banner = "Payroll approved and posted to ledger."; bannerError = false; remote.reload() },
                                                        { banner = it.message ?: "Approval failed."; bannerError = true },
                                                    )
                                                }
                                            },
                                            modifier = Modifier.weight(1f),
                                        )
                                    }
                                }
                            } else {
                                null
                            },
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}

/* ── General Ledger Journal (import payments + manual entry + reverse) ─────── */

@Composable
fun LedgerJournalScreen(repo: DynamicRepository) {
    val remote = rememberRemote("ledger-entries") { repo.get("ledger/entries") }
    val accRemote = rememberRemote("ledger-accounts") { repo.get("ledger/accounts") }
    val scope = rememberCoroutineScope()

    var entryDate by remember { mutableStateOf(LocalDate.now().toString()) }
    var memo by remember { mutableStateOf("") }
    var amountStr by remember { mutableStateOf("") }
    var debitAccId by remember { mutableStateOf<String?>(null) }
    var creditAccId by remember { mutableStateOf<String?>(null) }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    val accounts = accRemote.data.findRows(collection = "accounts").filterIsInstance<JsonObject>()
        .filter { it.bool("active") != false }
    val activeDebitId = debitAccId ?: accounts.firstOrNull()?.firstText("id")
    val activeCreditId = creditAccId ?: accounts.firstOrNull { it.firstText("id") != activeDebitId }?.firstText("id")

    val importPayments = rememberAction(onDone = remote.reload) {
        repo.post("ledger/import-payments").map { res ->
            val posted = res.int("posted") ?: 0
            val skipped = res.int("skippedClosed") ?: 0
            "Imported $posted payment(s) to ledger" + if (skipped > 0) " ($skipped skipped in closed period)." else "."
        }
    }

    val postJournal = rememberAction(onDone = remote.reload) {
        val dr = activeDebitId ?: return@rememberAction Result.failure(IllegalArgumentException("Select debit account."))
        val cr = activeCreditId ?: return@rememberAction Result.failure(IllegalArgumentException("Select credit account."))
        val amt = amountStr.trim().toIntOrNull()
            ?: return@rememberAction Result.failure(IllegalArgumentException("Enter a whole BDT amount."))
        repo.post(
            "ledger/entries",
            buildJsonObject {
                put("entryDate", entryDate.trim())
                put("memo", memo.trim())
                put("lines", buildJsonArray {
                    addJsonObject { put("accountId", dr); put("debitBdt", amt); put("creditBdt", 0) }
                    addJsonObject { put("accountId", cr); put("debitBdt", 0); put("creditBdt", amt) }
                })
            },
        ).map {
            memo = ""; amountStr = ""
            "Balanced journal entry posted."
        }
    }

    MdScreen {
        importPayments.message?.let { MdBanner(it, if (importPayments.failed) MdTone.Danger else MdTone.Success, onDismiss = importPayments.clear) }
        postJournal.message?.let { MdBanner(it, if (postJournal.failed) MdTone.Danger else MdTone.Success, onDismiss = postJournal.clear) }
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdCard {
            MdCardHeader(
                "Post journal entry",
                action = { MdGhostButton("Import payments", importPayments.run, enabled = !importPayments.running) },
            )
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                if (accounts.size >= 2) {
                    Text("Debit account", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    MdChips(
                        options = accounts.mapNotNull { it.firstText("id") },
                        selected = activeDebitId,
                        onSelect = { debitAccId = it },
                        labels = { id ->
                            val a = accounts.firstOrNull { it.firstText("id") == id }
                            "${a?.firstText("code") ?: ""} ${a?.firstText("name") ?: id}"
                        },
                    )
                    Text("Credit account", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    MdChips(
                        options = accounts.mapNotNull { it.firstText("id") }.filter { it != activeDebitId },
                        selected = activeCreditId,
                        onSelect = { creditAccId = it },
                        labels = { id ->
                            val a = accounts.firstOrNull { it.firstText("id") == id }
                            "${a?.firstText("code") ?: ""} ${a?.firstText("name") ?: id}"
                        },
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2), modifier = Modifier.fillMaxWidth()) {
                    MdField("Date", entryDate, { entryDate = it }, Modifier.weight(1f), placeholder = "YYYY-MM-DD")
                    MdField("Amount (BDT)", amountStr, { amountStr = it }, Modifier.weight(1f), numeric = true)
                }
                MdField("Memo (min 3 chars)", memo, { memo = it }, placeholder = "e.g. Monthly utility bill")
                MdPrimaryButton(
                    "Post balanced entry",
                    postJournal.run,
                    Modifier.fillMaxWidth(),
                    enabled = activeDebitId != null && activeCreditId != null && activeDebitId != activeCreditId &&
                        entryDate.trim().length == 10 && memo.trim().length >= 3 && (amountStr.trim().toIntOrNull() ?: 0) >= 1,
                    loading = postJournal.running,
                )
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val entries = remote.data.findRows(collection = "entries").filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Journal entries", badge = { MdBadge("${entries.size}") })
                if (entries.isEmpty()) {
                    MdEmptyState("Nothing posted")
                } else {
                    entries.forEach { e ->
                        val id = e.firstText("id")
                        val reversed = e.at("reversedBy").jobj() != null
                        val isReversal = e.at("reverses").jobj() != null
                        val lines = e.at("lines").list().filterIsInstance<JsonObject>()
                        MdRow(
                            title = e.firstText("memo") ?: "Entry",
                            subtitle = listOfNotNull("#${e.firstText("number") ?: ""}", e.firstText("postedByName"), e.firstText("source")).joinToString(" · "),
                            meta = e.firstText("entryDate"),
                            trailing = "৳${e.firstText("total") ?: "0"}",
                            badge = when {
                                reversed -> ({ MdBadge("Reversed", MdTone.Neutral) })
                                isReversal -> ({ MdBadge("Reversal", MdTone.Warning) })
                                else -> null
                            },
                            detail = {
                                Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                                    lines.forEach { l ->
                                        val dr = l.int("debit") ?: 0
                                        val cr = l.int("credit") ?: 0
                                        MdKeyValue(
                                            "${l.firstText("code") ?: ""} ${l.firstText("name") ?: ""}",
                                            if (dr > 0) "Dr ৳$dr" else "Cr ৳$cr",
                                        )
                                    }
                                    if (!reversed && !isReversal && id != null) {
                                        MdConfirmButton(
                                            text = "Reverse entry",
                                            confirmTitle = "Reverse journal entry #${e.firstText("number") ?: ""}?",
                                            confirmBody = "Posts a mirror-image reversal entry. An entry can only be reversed once.",
                                            onConfirm = {
                                                scope.launch {
                                                    repo.post("ledger/entries/$id/reverse", buildJsonObject {}).fold(
                                                        { banner = "Reversal entry posted."; bannerError = false; remote.reload() },
                                                        { banner = it.message ?: "Reversal failed."; bannerError = true },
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

/* ── Notification Outbox (inspect + retry parked) ──────────────────────────── */

private val OUTBOX_FILTERS = listOf("all", "parked", "pending", "sent")

@Composable
fun OutboxScreen(repo: DynamicRepository) {
    var filter by remember { mutableStateOf("all") }
    val remote = rememberRemote("outbox-$filter") {
        val path = if (filter == "all") "notifications/outbox" else "notifications/outbox?status=$filter"
        repo.get(path)
    }
    val scope = rememberCoroutineScope()
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    MdScreen {
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }
        MdChips(OUTBOX_FILTERS, filter, { filter = it }, labels = ::humanizeKey)

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val counts = remote.data.at("counts")
            MdStatGrid(
                listOf(
                    "Sent" to (counts.firstText("sent") ?: "0"),
                    "Pending" to (counts.firstText("pending") ?: "0"),
                    "Parked" to (counts.firstText("parked") ?: "0"),
                ),
                perRow = 3,
            )
            val rows = remote.data.findRows(collection = "messages").filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Message outbox", badge = { MdBadge("${rows.size}") })
                if (rows.isEmpty()) {
                    MdEmptyState("No messages in this view")
                } else {
                    rows.forEach { m ->
                        val id = m.firstText("id")
                        val status = m.firstText("status") ?: "pending"
                        MdRow(
                            title = "${humanizeKey(m.firstText("channel") ?: "msg")} · ${m.firstText("kind") ?: ""}",
                            subtitle = listOfNotNull(m.firstText("recipient"), m.firstText("lastError")).joinToString(" · "),
                            meta = m.firstText("sentAt", "createdAt"),
                            badge = { MdBadge(humanizeKey(status), toneFor(status)) },
                            detail = if (status == "parked" && id != null) {
                                {
                                    MdPrimaryButton(
                                        "Retry delivery now",
                                        onClick = {
                                            scope.launch {
                                                repo.post("notifications/outbox/$id/retry").fold(
                                                    { res ->
                                                        banner = "Retry result: ${res.firstText("status") ?: "queued"}."
                                                        bannerError = false
                                                        remote.reload()
                                                    },
                                                    { banner = it.message ?: "Retry failed."; bannerError = true },
                                                )
                                            }
                                        },
                                        modifier = Modifier.fillMaxWidth(),
                                    )
                                }
                            } else {
                                null
                            },
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}

/* ── Lab Analysers (register + one-time key + revoke) ──────────────────────── */

@Composable
fun AnalysersScreen(repo: DynamicRepository) {
    val remote = rememberRemote("interop-analysers") { repo.get("interop/analysers") }
    val scope = rememberCoroutineScope()

    var name by remember { mutableStateOf("") }
    var issuedKey by remember { mutableStateOf<String?>(null) }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    val register = rememberAction(onDone = remote.reload) {
        repo.post("interop/analysers", buildJsonObject { put("name", name.trim()) }).map { res ->
            name = ""
            issuedKey = res.firstText("key")
            "Analyser registered. Copy its device key below — it is shown once."
        }
    }

    MdScreen {
        register.message?.let { MdBanner(it, if (register.failed) MdTone.Danger else MdTone.Success, onDismiss = register.clear) }
        issuedKey?.let { key ->
            MdBanner("Device key (shown once): $key", MdTone.Warning, onDismiss = { issuedKey = null })
        }
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdCard {
            MdCardHeader("Register lab analyser (HL7 / ASTM)")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                MdField("Analyser name", name, { name = it }, placeholder = "e.g. Mindray BC-5150 Haematology")
                MdPrimaryButton(
                    "Register analyser",
                    register.run,
                    Modifier.fillMaxWidth(),
                    enabled = name.trim().length >= 2,
                    loading = register.running,
                )
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows(collection = "devices").filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Lab analysers", badge = { MdBadge("${rows.size}") })
                if (rows.isEmpty()) {
                    MdEmptyState("No analysers registered")
                } else {
                    rows.forEach { d ->
                        val id = d.firstText("id")
                        val active = d.bool("active") != false
                        MdRow(
                            title = d.firstText("name") ?: "Analyser",
                            subtitle = "Key prefix: ${d.firstText("keyPrefix") ?: "—"}",
                            meta = d.firstText("lastSeenAt")?.let { "Last seen: $it" } ?: d.firstText("createdAt"),
                            badge = { MdBadge(if (active) "Active" else "Revoked", if (active) MdTone.Success else MdTone.Neutral) },
                            detail = if (active && id != null) {
                                {
                                    MdConfirmButton(
                                        text = "Revoke device key",
                                        confirmTitle = "Revoke ${d.firstText("name") ?: "analyser"}?",
                                        confirmBody = "The analyser will immediately lose access to post results.",
                                        onConfirm = {
                                            scope.launch {
                                                repo.post("interop/analysers/$id/revoke").fold(
                                                    { banner = "Device key revoked."; bannerError = false; remote.reload() },
                                                    { banner = it.message ?: "Revoke failed."; bannerError = true },
                                                )
                                            }
                                        },
                                        modifier = Modifier.fillMaxWidth(),
                                    )
                                }
                            } else {
                                null
                            },
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}
