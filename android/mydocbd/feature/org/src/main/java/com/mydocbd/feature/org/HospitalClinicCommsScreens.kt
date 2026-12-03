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
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.LocalDate

/* ── Appointments (complete, no-show, cancel) ──────────────────────────────── */

private val APPT_FILTERS = listOf("all", "confirmed", "pending", "completed", "no_show", "cancelled")

@Composable
fun AppointmentsScreen(repo: DynamicRepository) {
    val remote = rememberRemote("clinic-appointments") { repo.get("appointments?limit=100") }
    val scope = rememberCoroutineScope()

    var filter by remember { mutableStateOf("all") }
    var query by remember { mutableStateOf("") }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    MdScreen {
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdChips(APPT_FILTERS, filter, { filter = it }, labels = ::humanizeKey)
        MdSearchField(query, { query = it }, placeholder = "Search patient or chamber")

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val all = remote.data.findRows().filterIsInstance<JsonObject>()
            val q = query.trim().lowercase()
            val rows = all.filter { a ->
                val st = a.firstText("status") ?: ""
                val matchesFilter = filter == "all" || st.equals(filter, ignoreCase = true)
                val matchesQuery = q.isEmpty() || listOfNotNull(
                    a.firstText("name"),
                    a.firstText("meta"),
                    a.firstText("initialDiagnosis"),
                ).any { it.lowercase().contains(q) }
                matchesFilter && matchesQuery
            }
            MdCard {
                MdCardHeader("Appointments", badge = { MdBadge("${rows.size}") })
                if (rows.isEmpty()) {
                    MdEmptyState("No appointments")
                } else {
                    rows.forEach { a ->
                        val id = a.firstText("id")
                        val status = a.firstText("status") ?: "confirmed"
                        val active = status == "confirmed" || status == "pending"
                        MdRow(
                            title = a.firstText("name") ?: "Patient",
                            subtitle = listOfNotNull(a.firstText("meta"), a.firstText("type")?.let(::humanizeKey)).joinToString(" · "),
                            meta = a.firstText("time"),
                            badge = { MdBadge(humanizeKey(status), toneFor(status)) },
                            detail = {
                                Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                                    a.firstText("initialDiagnosis")?.let { MdKeyValue("Initial note", it) }
                                    a.firstText("time")?.let { MdKeyValue("Slot", it) }
                                    if (active && id != null) {
                                        Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2), modifier = Modifier.fillMaxWidth()) {
                                            MdConfirmButton(
                                                text = "Complete",
                                                confirmTitle = "Mark appointment completed?",
                                                confirmBody = "Marks this visit completed.",
                                                onConfirm = {
                                                    scope.launch {
                                                        repo.post("appointments/$id/complete").fold(
                                                            { banner = "Appointment marked completed."; bannerError = false; remote.reload() },
                                                            { banner = it.message ?: "Could not complete."; bannerError = true },
                                                        )
                                                    }
                                                },
                                                modifier = Modifier.weight(1f),
                                            )
                                            MdConfirmButton(
                                                text = "No-show",
                                                confirmTitle = "Mark patient no-show?",
                                                confirmBody = "Records a no-show in the patient's history.",
                                                onConfirm = {
                                                    scope.launch {
                                                        repo.post("appointments/$id/no-show").fold(
                                                            { banner = "Marked as no-show."; bannerError = false; remote.reload() },
                                                            { banner = it.message ?: "Could not update."; bannerError = true },
                                                        )
                                                    }
                                                },
                                                modifier = Modifier.weight(1f),
                                            )
                                        }
                                        MdConfirmButton(
                                            text = "Cancel appointment",
                                            confirmTitle = "Cancel appointment?",
                                            confirmBody = "Notifies the patient and alerts the next waitlisted patient.",
                                            onConfirm = {
                                                scope.launch {
                                                    repo.post("appointments/$id/cancel").fold(
                                                        { banner = "Appointment cancelled."; bannerError = false; remote.reload() },
                                                        { banner = it.message ?: "Could not cancel."; bannerError = true },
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

/* ── Lab Orders (order tests + update status & result notes) ───────────────── */

private val LAB_ORDER_STATUSES = listOf("all", "requested", "scheduled", "sample_collected", "completed", "cancelled")

@Composable
fun ClinicLabOrdersScreen(repo: DynamicRepository) {
    val remote = rememberRemote("clinic-lab-orders") { repo.get("lab-orders?limit=100") }
    val patientsRemote = rememberRemote("lab-order-patients") { repo.get("patients?limit=80") }
    val testsRemote = rememberRemote("lab-order-tests") { repo.get("lab/tests") }
    val scope = rememberCoroutineScope()

    var patientSearch by remember { mutableStateOf("") }
    var selectedPatientId by remember { mutableStateOf<String?>(null) }
    var testsInput by remember { mutableStateOf("") }
    var homeCollection by remember { mutableStateOf(false) }
    var orderNote by remember { mutableStateOf("") }

    var filter by remember { mutableStateOf("all") }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    val allPatients = patientsRemote.data.findRows().filterIsInstance<JsonObject>()
    val pq = patientSearch.trim().lowercase()
    val filteredPatients = (if (pq.isEmpty()) allPatients else allPatients.filter { p ->
        listOfNotNull(p.firstText("name"), p.firstText("phone")).any { it.lowercase().contains(pq) }
    }).take(12)
    val activePatientId = selectedPatientId ?: filteredPatients.firstOrNull()?.firstText("id")
    val catalogueTests = testsRemote.data.findRows(collection = "tests").filterIsInstance<JsonObject>().take(12)

    val placeOrder = rememberAction(onDone = remote.reload) {
        val pid = activePatientId ?: return@rememberAction Result.failure(IllegalArgumentException("Select a patient first."))
        val testsList = testsInput.split(",", "\n").map { it.trim() }.filter { it.isNotEmpty() }
        if (testsList.isEmpty()) return@rememberAction Result.failure(IllegalArgumentException("Enter at least one test name or code."))
        repo.post(
            "lab-orders",
            buildJsonObject {
                put("patientId", pid)
                put("tests", buildJsonArray { testsList.forEach { add(it) } })
                put("homeCollection", homeCollection)
                if (orderNote.isNotBlank()) put("note", orderNote.trim())
            },
        ).map {
            testsInput = ""; orderNote = ""; homeCollection = false
            "Lab order placed."
        }
    }

    MdScreen {
        placeOrder.message?.let { MdBanner(it, if (placeOrder.failed) MdTone.Danger else MdTone.Success, onDismiss = placeOrder.clear) }
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdCard {
            MdCardHeader("New lab order")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                MdField("Find patient", patientSearch, { patientSearch = it }, placeholder = "Name or phone")
                if (filteredPatients.isNotEmpty()) {
                    MdChips(
                        options = filteredPatients.mapNotNull { it.firstText("id") },
                        selected = activePatientId,
                        onSelect = { selectedPatientId = it },
                        labels = { id ->
                            val p = filteredPatients.firstOrNull { it.firstText("id") == id }
                            p?.firstText("name") ?: id
                        },
                    )
                }
                if (catalogueTests.isNotEmpty()) {
                    Text("Quick-add from catalogue", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    MdChips(
                        options = catalogueTests.mapNotNull { it.firstText("code") ?: it.firstText("name") },
                        selected = null,
                        onSelect = { code ->
                            testsInput = if (testsInput.isBlank()) code else "$testsInput, $code"
                        },
                        labels = { it },
                    )
                }
                MdField("Tests (comma-separated)", testsInput, { testsInput = it }, placeholder = "CBC, HbA1c, Lipid Profile")
                MdField("Clinical note (optional)", orderNote, { orderNote = it })
                Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    Text("Home sample collection", fontSize = CcType.sm)
                    Switch(checked = homeCollection, onCheckedChange = { homeCollection = it })
                }
                MdPrimaryButton(
                    "Place lab order",
                    placeOrder.run,
                    Modifier.fillMaxWidth(),
                    enabled = activePatientId != null && testsInput.trim().isNotEmpty(),
                    loading = placeOrder.running,
                )
            }
        }

        MdChips(LAB_ORDER_STATUSES, filter, { filter = it }, labels = ::humanizeKey)

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val all = remote.data.findRows().filterIsInstance<JsonObject>()
            val rows = if (filter == "all") all else all.filter { it.firstText("status").equals(filter, ignoreCase = true) }
            MdCard {
                MdCardHeader("Lab orders", badge = { MdBadge("${rows.size}") })
                if (rows.isEmpty()) {
                    MdEmptyState("No lab orders")
                } else {
                    rows.forEach { o ->
                        val id = o.firstText("id")
                        val status = o.firstText("status") ?: "requested"
                        val tests = o.at("tests").list().mapNotNull { it.asText() }.joinToString(", ")
                        MdRow(
                            title = o.firstText("patientName") ?: "Patient",
                            subtitle = tests.ifBlank { "Lab order" },
                            meta = listOfNotNull(o.firstText("doctorName"), o.firstText("createdAt")).joinToString(" · "),
                            badge = { MdBadge(humanizeKey(status), toneFor(status)) },
                            detail = {
                                Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                                    o.firstText("note")?.let { MdKeyValue("Order note", it) }
                                    o.firstText("resultNote")?.let { MdKeyValue("Result note", it) }
                                    if (id != null && status != "completed" && status != "cancelled") {
                                        val nextStatuses = listOf("scheduled", "sample_collected", "completed", "cancelled").filter { it != status }
                                        MdChips(
                                            options = nextStatuses,
                                            selected = null,
                                            onSelect = { next ->
                                                scope.launch {
                                                    repo.patch("lab-orders/$id", buildJsonObject { put("status", next) }).fold(
                                                        { banner = "Order updated to ${humanizeKey(next)}."; bannerError = false; remote.reload() },
                                                        { banner = it.message ?: "Update failed."; bannerError = true },
                                                    )
                                                }
                                            },
                                            labels = { "Mark ${humanizeKey(it)}" },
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

/* ── Clinic Messages (inbox + live patient thread + reply) ─────────────────── */

@Composable
fun ClinicMessagesScreen(repo: DynamicRepository) {
    val inboxRemote = rememberRemote("clinic-messages-inbox") { repo.get("messages/inbox") }
    var activePatientId by remember { mutableStateOf<String?>(null) }
    var activePatientName by remember { mutableStateOf("") }

    if (activePatientId != null) {
        PatientMessageThread(
            repo = repo,
            patientId = activePatientId!!,
            patientName = activePatientName,
            onBack = {
                activePatientId = null
                inboxRemote.reload()
            },
        )
        return
    }

    MdScreen {
        MdPageState(inboxRemote.loading, inboxRemote.error, onRetry = inboxRemote.reload) {
            val threads = inboxRemote.data.findRows().filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Patient messages", badge = { MdBadge("${threads.size}") })
                if (threads.isEmpty()) {
                    MdEmptyState("No messages", "Patient messages land here. Tap any conversation to reply.")
                } else {
                    threads.forEach { t ->
                        val pid = t.firstText("patientId")
                        val pname = t.firstText("patientName") ?: "Patient"
                        MdRow(
                            title = pname,
                            subtitle = t.firstText("lastMessage") ?: "",
                            meta = listOfNotNull(t.firstText("lastSenderName"), t.firstText("lastAt")).joinToString(" · "),
                            onClick = if (pid != null) {
                                {
                                    activePatientId = pid
                                    activePatientName = pname
                                }
                            } else null,
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}

@Composable
private fun PatientMessageThread(
    repo: DynamicRepository,
    patientId: String,
    patientName: String,
    onBack: () -> Unit,
) {
    val threadRemote = rememberRemote("thread-$patientId") { repo.get("patients/$patientId/messages") }
    var replyText by remember { mutableStateOf("") }

    val sendReply = rememberAction(onDone = threadRemote.reload) {
        repo.post("patients/$patientId/messages", buildJsonObject { put("body", replyText.trim()) }).map {
            replyText = ""
            "Reply sent."
        }
    }

    MdScreen {
        Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
            MdGhostButton("← Inbox", onBack)
            MdGhostButton("Refresh", threadRemote.reload)
        }
        sendReply.message?.let { MdBanner(it, if (sendReply.failed) MdTone.Danger else MdTone.Success, onDismiss = sendReply.clear) }

        MdPageState(threadRemote.loading, threadRemote.error, onRetry = threadRemote.reload) {
            val msgs = threadRemote.data.findRows().filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader(patientName, badge = { MdBadge("${msgs.size}") })
                if (msgs.isEmpty()) {
                    MdEmptyState("No messages in this thread")
                } else {
                    msgs.forEach { m ->
                        val mine = m.bool("mine") == true
                        MdRow(
                            title = m.firstText("body") ?: "",
                            subtitle = m.firstText("senderName") ?: "",
                            meta = m.firstText("at"),
                            badge = { MdBadge(if (mine) "You" else humanizeKey(m.firstText("senderRole") ?: "patient"), if (mine) MdTone.Info else MdTone.Neutral) },
                        )
                    }
                }
            }
        }

        MdCard {
            MdCardHeader("Send reply")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                MdField("Message", replyText, { replyText = it }, lines = 3, placeholder = "Write a reply to $patientName")
                MdPrimaryButton(
                    "Send reply",
                    sendReply.run,
                    Modifier.fillMaxWidth(),
                    enabled = replyText.trim().isNotEmpty(),
                    loading = sendReply.running,
                )
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}

/* ── EPI Vaccinations (due/overdue + mark given) ───────────────────────────── */

@Composable
fun VaccinationsScreen(repo: DynamicRepository) {
    var overdueOnly by remember { mutableStateOf(false) }
    val remote = rememberRemote("clinic-vaccines-$overdueOnly") {
        repo.get(if (overdueOnly) "vaccinations?overdueOnly=1" else "vaccinations?dueDays=30")
    }
    val scope = rememberCoroutineScope()

    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    MdScreen {
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdChips(
            options = listOf("due", "overdue"),
            selected = if (overdueOnly) "overdue" else "due",
            onSelect = { overdueOnly = (it == "overdue") },
            labels = { if (it == "overdue") "Overdue only" else "Due in 30 days" },
        )

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows().filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Vaccinations due", badge = { MdBadge("${rows.size}", if (rows.isNotEmpty()) MdTone.Warning else MdTone.Neutral) })
                if (rows.isEmpty()) {
                    MdEmptyState("Nothing scheduled", "Upcoming and overdue EPI vaccine doses appear here.")
                } else {
                    rows.forEach { v ->
                        val id = v.firstText("id")
                        val overdue = v.bool("overdue") == true
                        MdRow(
                            title = "${v.firstText("vaccine") ?: "Vaccine"} · ${v.firstText("childName") ?: v.firstText("patientName") ?: ""}",
                            subtitle = listOfNotNull(v.firstText("patientName"), v.firstText("patientPhone")).joinToString(" · "),
                            meta = "Due ${v.firstText("dueAt") ?: ""}",
                            badge = { MdBadge(if (overdue) "Overdue" else "Due", if (overdue) MdTone.Danger else MdTone.Warning) },
                            detail = {
                                if (id != null) {
                                    VaccineGivenForm(
                                        vaccine = v.firstText("vaccine") ?: "dose",
                                        onMarkGiven = { note ->
                                            scope.launch {
                                                repo.patch(
                                                    "vaccinations/$id",
                                                    buildJsonObject {
                                                        put("given", true)
                                                        if (note.isNotBlank()) put("note", note.trim())
                                                    },
                                                ).fold(
                                                    { banner = "Vaccination recorded as given."; bannerError = false; remote.reload() },
                                                    { banner = it.message ?: "Could not update."; bannerError = true },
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
private fun VaccineGivenForm(vaccine: String, onMarkGiven: (String) -> Unit) {
    var note by remember { mutableStateOf("") }
    Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
        MdField("Batch / site note (optional)", note, { note = it })
        MdConfirmButton(
            text = "Mark $vaccine given",
            confirmTitle = "Record vaccine given?",
            confirmBody = "Marks this dose administered today.",
            onConfirm = { onMarkGiven(note); note = "" },
            modifier = Modifier.fillMaxWidth(),
        )
    }
}

/* ── Equipment Maintenance Contracts (add + end early) ─────────────────────── */

private val CONTRACT_KINDS = listOf("amc", "cmc", "warranty", "calibration")

@Composable
fun EquipmentContractsScreen(repo: DynamicRepository) {
    val remote = rememberRemote("equip-contracts") { repo.get("equipment/contracts") }
    val equipRemote = rememberRemote("equip-contracts-list") { repo.get("equipment") }
    val scope = rememberCoroutineScope()

    val today = remember { LocalDate.now().toString() }
    val nextYear = remember { LocalDate.now().plusYears(1).toString() }

    var selectedEquipId by remember { mutableStateOf<String?>(null) }
    var kind by remember { mutableStateOf("amc") }
    var vendor by remember { mutableStateOf("") }
    var reference by remember { mutableStateOf("") }
    var startsOn by remember { mutableStateOf(today) }
    var endsOn by remember { mutableStateOf(nextYear) }
    var costStr by remember { mutableStateOf("0") }
    var coversParts by remember { mutableStateOf(false) }

    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    val equipment = equipRemote.data.findRows().filterIsInstance<JsonObject>()
    val activeEquipId = selectedEquipId ?: equipment.firstOrNull()?.firstText("id")

    val addContract = rememberAction(onDone = remote.reload) {
        val eid = activeEquipId ?: return@rememberAction Result.failure(IllegalArgumentException("Select equipment first."))
        val cost = costStr.trim().toIntOrNull() ?: 0
        repo.post(
            "equipment/$eid/contracts",
            buildJsonObject {
                put("kind", kind)
                put("vendor", vendor.trim())
                if (reference.isNotBlank()) put("reference", reference.trim())
                put("startsOn", startsOn.trim())
                put("endsOn", endsOn.trim())
                put("costBdt", cost)
                put("coversParts", coversParts)
            },
        ).map {
            vendor = ""; reference = ""; costStr = "0"; coversParts = false
            "Maintenance contract added."
        }
    }

    MdScreen {
        addContract.message?.let { MdBanner(it, if (addContract.failed) MdTone.Danger else MdTone.Success, onDismiss = addContract.clear) }
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdCard {
            MdCardHeader("New maintenance contract")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                if (equipment.isEmpty()) {
                    Text("Register biomedical equipment first before adding a contract.", fontSize = CcType.sm, color = MaterialTheme.colorScheme.onSurfaceVariant)
                } else {
                    Text("Equipment", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    MdChips(
                        options = equipment.mapNotNull { it.firstText("id") },
                        selected = activeEquipId,
                        onSelect = { selectedEquipId = it },
                        labels = { id -> equipment.firstOrNull { it.firstText("id") == id }?.firstText("name") ?: id },
                    )
                    Text("Contract type", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    MdChips(CONTRACT_KINDS, kind, { kind = it }, labels = { it.uppercase() })
                    MdField("Vendor", vendor, { vendor = it }, placeholder = "e.g. Siemens Healthineers BD")
                    Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                        MdField("Starts (YYYY-MM-DD)", startsOn, { startsOn = it }, Modifier.weight(1f))
                        MdField("Ends (YYYY-MM-DD)", endsOn, { endsOn = it }, Modifier.weight(1f))
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                        MdField("Annual cost (BDT)", costStr, { costStr = it }, Modifier.weight(1f), numeric = true)
                        MdField("Reference", reference, { reference = it }, Modifier.weight(1f))
                    }
                    Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                        Text("Covers spare parts", fontSize = CcType.sm)
                        Switch(checked = coversParts, onCheckedChange = { coversParts = it })
                    }
                    MdPrimaryButton(
                        "Save contract",
                        addContract.run,
                        Modifier.fillMaxWidth(),
                        enabled = activeEquipId != null && vendor.trim().length >= 2 && startsOn.trim().length == 10 && endsOn.trim().length == 10,
                        loading = addContract.running,
                    )
                }
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val contracts = remote.data.findRows(collection = "contracts").filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Maintenance contracts", badge = { MdBadge("${contracts.size}") })
                if (contracts.isEmpty()) {
                    MdEmptyState("No maintenance contracts")
                } else {
                    contracts.forEach { c ->
                        val id = c.firstText("id")
                        val state = c.firstText("state") ?: "running"
                        val endedOn = c.firstText("endedOn")
                        MdRow(
                            title = "${c.firstText("equipment.name") ?: "Equipment"} · ${c.firstText("vendor") ?: ""}",
                            subtitle = "${(c.firstText("kind") ?: "").uppercase()} · ${c.firstText("startsOn") ?: ""} → ${c.firstText("endsOn") ?: ""}",
                            trailing = "৳${c.int("costBdt") ?: 0}",
                            badge = { MdBadge(humanizeKey(state), toneFor(state)) },
                            detail = {
                                Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                                    c.firstText("reference")?.let { MdKeyValue("Reference", it) }
                                    MdKeyValue("Covers parts", if (c.bool("coversParts") == true) "Yes" else "No")
                                    endedOn?.let { MdKeyValue("Ended early on", it) }
                                    c.firstText("endReason")?.let { MdKeyValue("End reason", it) }
                                    if (id != null && endedOn == null && state != "ended") {
                                        EndContractForm(
                                            defaultDate = today,
                                            onEnd = { date, reason ->
                                                scope.launch {
                                                    repo.post(
                                                        "equipment/contracts/$id/end",
                                                        buildJsonObject {
                                                            put("endedOn", date.trim())
                                                            put("reason", reason.trim())
                                                        },
                                                    ).fold(
                                                        { banner = "Contract ended early."; bannerError = false; remote.reload() },
                                                        { banner = it.message ?: "Could not end contract."; bannerError = true },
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
private fun EndContractForm(defaultDate: String, onEnd: (String, String) -> Unit) {
    var date by remember { mutableStateOf(defaultDate) }
    var reason by remember { mutableStateOf("") }
    Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
        MdField("End date (YYYY-MM-DD)", date, { date = it })
        MdField("Reason (min 3 chars)", reason, { reason = it })
        MdConfirmButton(
            text = "End contract early",
            confirmTitle = "End maintenance contract?",
            confirmBody = "Ends this contract on $date and frees the remaining term.",
            onConfirm = { onEnd(date, reason); reason = "" },
            enabled = date.trim().length == 10 && reason.trim().length >= 3,
            modifier = Modifier.fillMaxWidth(),
        )
    }
}
