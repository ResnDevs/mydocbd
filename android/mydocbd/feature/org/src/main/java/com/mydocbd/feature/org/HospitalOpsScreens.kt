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
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZonedDateTime

/* ── Operation Theatre (theatres + booking + cancel) ───────────────────────── */

private val DURATION_OPTIONS = listOf("30", "60", "90", "120", "180")

@Composable
fun TheatreScheduleScreen(repo: DynamicRepository) {
    val theatresRemote = rememberRemote("ot-theatres") { repo.get("theatres") }
    val casesRemote = rememberRemote("ot-cases") { repo.get("theatre/cases") }
    val patientsRemote = rememberRemote("ot-patients") { repo.get("patients") }
    val scope = rememberCoroutineScope()

    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    // Add theatre state
    var newTheatreName by remember { mutableStateOf("") }

    // Book surgery case state
    var selectedTheatreId by remember { mutableStateOf<String?>(null) }
    var patientSearch by remember { mutableStateOf("") }
    var selectedPatientId by remember { mutableStateOf<String?>(null) }
    var procedure by remember { mutableStateOf("") }
    var surgeonName by remember { mutableStateOf("") }
    var anaesthetistName by remember { mutableStateOf("") }
    var dateStr by remember { mutableStateOf(LocalDate.now().toString()) }
    var timeStr by remember { mutableStateOf("10:00") }
    var durationMin by remember { mutableStateOf("60") }
    var notes by remember { mutableStateOf("") }

    val theatres = theatresRemote.data.findRows(collection = "theatres").filterIsInstance<JsonObject>()
    val activeTheatres = remember(theatres) { theatres.filter { it.bool("active") != false } }
    val activeTheatreId = selectedTheatreId ?: activeTheatres.firstOrNull()?.firstText("id")

    val allPatients = patientsRemote.data.findRows().filterIsInstance<JsonObject>()
    val pQuery = patientSearch.trim().lowercase()
    val matchedPatients = remember(allPatients, pQuery) {
        (if (pQuery.isEmpty()) allPatients else allPatients.filter { p ->
            listOfNotNull(p.firstText("name"), p.firstText("phone"), p.firstText("id"))
                .joinToString(" ").lowercase().contains(pQuery)
        }).take(12)
    }
    val activePatientId = selectedPatientId ?: matchedPatients.firstOrNull()?.firstText("id")

    val createTheatre = rememberAction(onDone = theatresRemote.reload) {
        repo.post("theatres", buildJsonObject { put("name", newTheatreName.trim()) }).map {
            newTheatreName = ""
            "Operating theatre added."
        }
    }

    val bookCase = rememberAction(onDone = casesRemote.reload) {
        val tid = activeTheatreId ?: return@rememberAction Result.failure(IllegalArgumentException("Select a theatre first."))
        val pid = activePatientId ?: return@rememberAction Result.failure(IllegalArgumentException("Select a patient first."))
        val parsed = runCatching {
            val d = LocalDate.parse(dateStr.trim())
            val t = LocalTime.parse(timeStr.trim())
            val startZdt = ZonedDateTime.of(d, t, ZoneId.systemDefault())
            val endZdt = startZdt.plusMinutes(durationMin.toLongOrNull() ?: 60L)
            startZdt.toInstant().toString() to endZdt.toInstant().toString()
        }.getOrElse {
            return@rememberAction Result.failure(IllegalArgumentException("Use date YYYY-MM-DD and 24h time HH:MM."))
        }
        repo.post(
            "theatre/cases",
            buildJsonObject {
                put("theatreId", tid)
                put("patientId", pid)
                put("procedure", procedure.trim())
                put("surgeonName", surgeonName.trim())
                if (anaesthetistName.isNotBlank()) put("anaesthetistName", anaesthetistName.trim())
                put("scheduledStart", parsed.first)
                put("scheduledEnd", parsed.second)
                if (notes.isNotBlank()) put("notes", notes.trim())
            },
        ).map {
            procedure = ""; surgeonName = ""; anaesthetistName = ""; notes = ""
            "Surgery case booked."
        }
    }

    MdScreen {
        createTheatre.message?.let { MdBanner(it, if (createTheatre.failed) MdTone.Danger else MdTone.Success, onDismiss = createTheatre.clear) }
        bookCase.message?.let { MdBanner(it, if (bookCase.failed) MdTone.Danger else MdTone.Success, onDismiss = bookCase.clear) }
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdCard {
            MdCardHeader("Operating theatres", badge = { MdBadge("${activeTheatres.size}") })
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                MdField("New theatre name", newTheatreName, { newTheatreName = it }, placeholder = "e.g. OT-1 · General")
                MdPrimaryButton(
                    "Add theatre",
                    createTheatre.run,
                    Modifier.fillMaxWidth(),
                    enabled = newTheatreName.trim().isNotEmpty(),
                    loading = createTheatre.running,
                )
            }
        }

        MdCard {
            MdCardHeader("Book surgery case")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                if (activeTheatres.isEmpty()) {
                    Text("Add an operating theatre above before booking a case.", fontSize = CcType.sm, color = MaterialTheme.colorScheme.onSurfaceVariant)
                } else {
                    Text("Theatre", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    MdChips(
                        options = activeTheatres.mapNotNull { it.firstText("id") },
                        selected = activeTheatreId,
                        onSelect = { selectedTheatreId = it },
                        labels = { tid -> activeTheatres.firstOrNull { it.firstText("id") == tid }?.firstText("name") ?: tid },
                    )
                    MdSearchField(patientSearch, { patientSearch = it }, placeholder = "Search patient by name or phone")
                    if (matchedPatients.isNotEmpty()) {
                        MdChips(
                            options = matchedPatients.mapNotNull { it.firstText("id") },
                            selected = activePatientId,
                            onSelect = { selectedPatientId = it },
                            labels = { pid -> matchedPatients.firstOrNull { it.firstText("id") == pid }?.firstText("name") ?: pid },
                        )
                    }
                    MdField("Procedure", procedure, { procedure = it }, placeholder = "e.g. Laparoscopic cholecystectomy")
                    MdField("Surgeon name", surgeonName, { surgeonName = it }, placeholder = "Dr. ...")
                    MdField("Anaesthetist (optional)", anaesthetistName, { anaesthetistName = it })
                    Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2), modifier = Modifier.fillMaxWidth()) {
                        MdField("Date", dateStr, { dateStr = it }, Modifier.weight(1f), placeholder = "YYYY-MM-DD")
                        MdField("Start (24h)", timeStr, { timeStr = it }, Modifier.weight(1f), placeholder = "10:00")
                    }
                    Text("Duration (minutes)", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    MdChips(DURATION_OPTIONS, durationMin, { durationMin = it }, labels = { "$it min" })
                    MdField("Notes (optional)", notes, { notes = it }, lines = 2)
                    MdPrimaryButton(
                        "Book operation",
                        bookCase.run,
                        Modifier.fillMaxWidth(),
                        enabled = activeTheatreId != null && activePatientId != null && procedure.trim().length >= 2 && surgeonName.trim().length >= 2,
                        loading = bookCase.running,
                    )
                }
            }
        }

        MdPageState(casesRemote.loading, casesRemote.error, onRetry = casesRemote.reload) {
            val cases = casesRemote.data.findRows(collection = "cases").filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Theatre schedule", badge = { MdBadge("${cases.size}") })
                if (cases.isEmpty()) {
                    MdEmptyState("Nothing booked", "Book a surgery case above.")
                } else {
                    cases.forEach { c ->
                        val id = c.firstText("id")
                        val status = c.firstText("status") ?: "scheduled"
                        MdRow(
                            title = c.firstText("procedure") ?: "Surgery",
                            subtitle = listOfNotNull(c.firstText("patient.name"), c.firstText("surgeonName")).joinToString(" · ").ifBlank { null },
                            meta = c.firstText("scheduledStart"),
                            trailing = c.firstText("theatre.name"),
                            badge = { MdBadge(humanizeKey(status), toneFor(status)) },
                            detail = {
                                Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                                    c.firstText("anaesthetistName")?.let { MdKeyValue("Anaesthetist", it) }
                                    c.firstText("scheduledEnd")?.let { MdKeyValue("Scheduled end", it) }
                                    c.firstText("notes")?.let { MdKeyValue("Notes", it) }
                                    if (status == "scheduled" && id != null) {
                                        TheatreCancelForm { reason ->
                                            scope.launch {
                                                repo.post(
                                                    "theatre/cases/$id/cancel",
                                                    buildJsonObject { put("reason", reason.trim()) },
                                                ).fold(
                                                    { banner = "Case cancelled."; bannerError = false; casesRemote.reload() },
                                                    { banner = it.message ?: "Could not cancel."; bannerError = true },
                                                )
                                            }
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
private fun TheatreCancelForm(onCancel: (String) -> Unit) {
    var reason by remember { mutableStateOf("") }
    Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
        MdField("Cancellation reason", reason, { reason = it }, placeholder = "Minimum 3 characters")
        MdConfirmButton(
            text = "Cancel booking",
            confirmTitle = "Cancel this surgery booking?",
            confirmBody = "This frees the theatre slot and surgeon.",
            onConfirm = { onCancel(reason); reason = "" },
            enabled = reason.trim().length >= 3,
            modifier = Modifier.fillMaxWidth(),
        )
    }
}

/* ── Cashier shift (open / view / close) ───────────────────────────────────── */

@Composable
fun CashierShiftScreen(repo: DynamicRepository) {
    val remote = rememberRemote("cashier-current-shift") { repo.get("cashier/shifts/current") }
    val scope = rememberCoroutineScope()

    var openingFloat by remember { mutableStateOf("0") }
    var countedCash by remember { mutableStateOf("") }
    var closeNote by remember { mutableStateOf("") }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    val openShift = rememberAction(onDone = remote.reload) {
        val amount = openingFloat.trim().toIntOrNull()
            ?: return@rememberAction Result.failure(IllegalArgumentException("Enter a whole BDT amount."))
        repo.post("cashier/shifts", buildJsonObject { put("openingFloatBdt", amount) }).map {
            openingFloat = "0"
            "Cashier shift opened."
        }
    }

    MdScreen {
        openShift.message?.let { MdBanner(it, if (openShift.failed) MdTone.Danger else MdTone.Success, onDismiss = openShift.clear) }
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val shift = remote.data.at("shift").jobj()
            if (shift == null) {
                MdCard {
                    MdCardHeader("Open cash shift")
                    Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                        Text(
                            "Enter your opening drawer float to start taking payments under your shift.",
                            fontSize = CcType.sm,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        MdField("Opening float (BDT)", openingFloat, { openingFloat = it }, numeric = true)
                        MdPrimaryButton(
                            "Open shift",
                            openShift.run,
                            Modifier.fillMaxWidth(),
                            enabled = openingFloat.trim().toIntOrNull()?.let { it >= 0 } == true,
                            loading = openShift.running,
                        )
                    }
                }
            } else {
                val shiftId = shift.firstText("id")
                val floatBdt = shift.int("openingFloatBdt") ?: 0
                val cashBdt = shift.int("takings.cashBdt") ?: 0
                val otherBdt = shift.int("takings.otherBdt") ?: 0
                val expectedBdt = floatBdt + cashBdt

                MdStatGrid(
                    listOf(
                        "Opening float" to "৳$floatBdt",
                        "Cash taken" to "৳$cashBdt",
                        "Expected in drawer" to "৳$expectedBdt",
                        "Card / MFS" to "৳$otherBdt",
                    ),
                    perRow = 2,
                )

                MdCard {
                    MdCardHeader("Close & reconcile shift", badge = { MdBadge("Open", MdTone.Success) })
                    Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                        shift.firstText("openedAt")?.let { MdKeyValue("Opened", it) }
                        MdField("Counted cash in drawer (BDT)", countedCash, { countedCash = it }, numeric = true, placeholder = "$expectedBdt")
                        MdField("Closing note (optional)", closeNote, { closeNote = it }, lines = 2)
                        MdConfirmButton(
                            text = "Close shift",
                            confirmTitle = "Close your cash shift?",
                            confirmBody = "Expected drawer cash is ৳$expectedBdt. Variance is recorded against your count.",
                            onConfirm = {
                                val sid = shiftId ?: return@MdConfirmButton
                                val counted = countedCash.trim().toIntOrNull() ?: return@MdConfirmButton
                                scope.launch {
                                    repo.post(
                                        "cashier/shifts/$sid/close",
                                        buildJsonObject {
                                            put("countedCashBdt", counted)
                                            if (closeNote.isNotBlank()) put("note", closeNote.trim())
                                        },
                                    ).fold(
                                        {
                                            countedCash = ""; closeNote = ""
                                            banner = "Shift closed and reconciled."
                                            bannerError = false
                                            remote.reload()
                                        },
                                        { banner = it.message ?: "Could not close shift."; bannerError = true },
                                    )
                                }
                            },
                            enabled = shiftId != null && countedCash.trim().toIntOrNull()?.let { it >= 0 } == true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}

/* ── Incidents (report + review) ───────────────────────────────────────────── */

private val INCIDENT_KINDS = listOf("clinical", "medication", "fall", "transfusion", "equipment", "infection", "security", "other")
private val HARM_LEVELS = listOf("none", "minor", "moderate", "severe", "death")

@Composable
fun IncidentsScreen(repo: DynamicRepository) {
    val remote = rememberRemote("incidents") { repo.get("incidents") }
    val scope = rememberCoroutineScope()

    var kind by remember { mutableStateOf("clinical") }
    var location by remember { mutableStateOf("") }
    var narrative by remember { mutableStateOf("") }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    val report = rememberAction(onDone = remote.reload) {
        repo.post(
            "incidents",
            buildJsonObject {
                put("kind", kind)
                put("occurredAt", Instant.now().toString())
                put("location", location.trim())
                put("narrative", narrative.trim())
            },
        ).map {
            location = ""; narrative = ""
            "Incident reported."
        }
    }

    MdScreen {
        report.message?.let { MdBanner(it, if (report.failed) MdTone.Danger else MdTone.Success, onDismiss = report.clear) }
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdCard {
            MdCardHeader("Report incident")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                Text("Category", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                MdChips(INCIDENT_KINDS, kind, { kind = it }, labels = ::humanizeKey)
                MdField("Location", location, { location = it }, placeholder = "e.g. ICU Bed 3 / Ward B")
                MdField("What happened (min 10 chars)", narrative, { narrative = it }, lines = 3)
                MdPrimaryButton(
                    "Submit incident report",
                    report.run,
                    Modifier.fillMaxWidth(),
                    enabled = location.trim().length >= 2 && narrative.trim().length >= 10,
                    loading = report.running,
                )
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows(collection = "incidents").filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Incidents", badge = { MdBadge("${rows.size}") })
                if (rows.isEmpty()) {
                    MdEmptyState("No incidents reported")
                } else {
                    rows.forEach { inc ->
                        val id = inc.firstText("id")
                        val status = inc.firstText("status") ?: "open"
                        MdRow(
                            title = humanizeKey(inc.firstText("kind") ?: "incident"),
                            subtitle = listOfNotNull(inc.firstText("location"), inc.firstText("reportedByName")).joinToString(" · ").ifBlank { null },
                            meta = inc.firstText("occurredAt", "createdAt"),
                            badge = { MdBadge(humanizeKey(status), if (status == "reviewed") MdTone.Success else MdTone.Warning) },
                            detail = {
                                Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                                    inc.firstText("narrative")?.let { MdKeyValue("Narrative", it) }
                                    inc.firstText("harm")?.let { MdKeyValue("Harm", humanizeKey(it)) }
                                    inc.firstText("findings")?.let { MdKeyValue("Findings", it) }
                                    inc.firstText("actions")?.let { MdKeyValue("Actions taken", it) }
                                    if (status == "open" && id != null) {
                                        IncidentReviewForm { harm, findings, actions ->
                                            scope.launch {
                                                repo.post(
                                                    "incidents/$id/review",
                                                    buildJsonObject {
                                                        put("harm", harm)
                                                        put("findings", findings.trim())
                                                        put("actions", actions.trim())
                                                    },
                                                ).fold(
                                                    { banner = "Incident review recorded."; bannerError = false; remote.reload() },
                                                    { banner = it.message ?: "Review failed."; bannerError = true },
                                                )
                                            }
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
private fun IncidentReviewForm(onReview: (String, String, String) -> Unit) {
    var harm by remember { mutableStateOf("none") }
    var findings by remember { mutableStateOf("") }
    var actions by remember { mutableStateOf("") }
    Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
        Text("Harm level", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
        MdChips(HARM_LEVELS, harm, { harm = it }, labels = ::humanizeKey)
        MdField("Review findings (min 10 chars)", findings, { findings = it }, lines = 2)
        MdField("Corrective actions (min 3 chars)", actions, { actions = it }, lines = 2)
        MdConfirmButton(
            text = "Record review",
            confirmTitle = "Complete incident review?",
            confirmBody = "An incident can only be reviewed once, and not by its reporter.",
            onConfirm = { onReview(harm, findings, actions) },
            enabled = findings.trim().length >= 10 && actions.trim().length >= 3,
            modifier = Modifier.fillMaxWidth(),
        )
    }
}

/* ── Facility Work Orders (create + lifecycle) ─────────────────────────────── */

private val WORK_ORDER_PRIORITIES = listOf("urgent", "normal", "low")

@Composable
fun WorkOrdersScreen(repo: DynamicRepository) {
    val remote = rememberRemote("work-orders") { repo.get("work-orders") }
    val scope = rememberCoroutineScope()

    var title by remember { mutableStateOf("") }
    var location by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }
    var priority by remember { mutableStateOf("normal") }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    val createOrder = rememberAction(onDone = remote.reload) {
        repo.post(
            "work-orders",
            buildJsonObject {
                put("title", title.trim())
                put("location", location.trim())
                put("description", description.trim())
                put("priority", priority)
            },
        ).map {
            title = ""; location = ""; description = ""
            "Work order reported."
        }
    }

    MdScreen {
        createOrder.message?.let { MdBanner(it, if (createOrder.failed) MdTone.Danger else MdTone.Success, onDismiss = createOrder.clear) }
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdCard {
            MdCardHeader("Report facility work order")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                Text("Priority", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                MdChips(WORK_ORDER_PRIORITIES, priority, { priority = it }, labels = ::humanizeKey)
                MdField("Title", title, { title = it }, placeholder = "e.g. Suction pump power failure")
                MdField("Location", location, { location = it }, placeholder = "e.g. OT-2")
                MdField("Description", description, { description = it }, lines = 2)
                MdPrimaryButton(
                    "Create work order",
                    createOrder.run,
                    Modifier.fillMaxWidth(),
                    enabled = title.trim().length >= 3 && location.trim().length >= 2 && description.trim().length >= 3,
                    loading = createOrder.running,
                )
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows(collection = "workOrders").filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Open work orders", badge = { MdBadge("${rows.size}") })
                if (rows.isEmpty()) {
                    MdEmptyState("No open work orders")
                } else {
                    rows.forEach { w ->
                        val id = w.firstText("id")
                        val status = w.firstText("status") ?: "reported"
                        val prio = w.firstText("priority") ?: "normal"
                        MdRow(
                            title = w.firstText("title") ?: "Work order",
                            subtitle = listOfNotNull(w.firstText("location"), w.firstText("equipment.name")).joinToString(" · ").ifBlank { null },
                            meta = w.firstText("createdAt"),
                            trailing = humanizeKey(prio),
                            badge = { MdBadge(humanizeKey(status), toneFor(status)) },
                            detail = {
                                if (id != null) {
                                    WorkOrderActions(
                                        status = status,
                                        description = w.firstText("description"),
                                        doneNote = w.firstText("doneNote"),
                                        onStart = {
                                            scope.launch {
                                                repo.post("work-orders/$id/start").fold(
                                                    { banner = "Work started."; bannerError = false; remote.reload() },
                                                    { banner = it.message ?: "Could not start."; bannerError = true },
                                                )
                                            }
                                        },
                                        onDone = { note ->
                                            scope.launch {
                                                repo.post("work-orders/$id/done", buildJsonObject { put("note", note.trim()) }).fold(
                                                    { banner = "Marked done. Someone else can now verify and close it."; bannerError = false; remote.reload() },
                                                    { banner = it.message ?: "Could not mark done."; bannerError = true },
                                                )
                                            }
                                        },
                                        onClose = {
                                            scope.launch {
                                                repo.post("work-orders/$id/close").fold(
                                                    { banner = "Work order verified and closed."; bannerError = false; remote.reload() },
                                                    { banner = it.message ?: "Could not close."; bannerError = true },
                                                )
                                            }
                                        },
                                        onCancel = {
                                            scope.launch {
                                                repo.post("work-orders/$id/cancel").fold(
                                                    { banner = "Work order cancelled."; bannerError = false; remote.reload() },
                                                    { banner = it.message ?: "Could not cancel."; bannerError = true },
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
private fun WorkOrderActions(
    status: String,
    description: String?,
    doneNote: String?,
    onStart: () -> Unit,
    onDone: (String) -> Unit,
    onClose: () -> Unit,
    onCancel: () -> Unit,
) {
    var note by remember { mutableStateOf("") }
    Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
        description?.let { MdKeyValue("Details", it) }
        doneNote?.let { MdKeyValue("Completion note", it) }
        if (status == "reported" || status == "assigned") {
            Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2), modifier = Modifier.fillMaxWidth()) {
                MdPrimaryButton("Start work", onStart, Modifier.weight(1f))
                MdConfirmButton(
                    text = "Cancel",
                    confirmTitle = "Cancel work order?",
                    confirmBody = "This withdraws the work order before work starts.",
                    onConfirm = onCancel,
                    modifier = Modifier.weight(1f),
                )
            }
        }
        if (status == "assigned" || status == "in_progress") {
            MdField("Completion note (min 3 chars)", note, { note = it })
            MdPrimaryButton("Mark done", { onDone(note); note = "" }, Modifier.fillMaxWidth(), enabled = note.trim().length >= 3)
        }
        if (status == "done") {
            MdConfirmButton(
                text = "Verify & close",
                confirmTitle = "Close this work order?",
                confirmBody = "Must be closed by someone other than whoever marked it done.",
                onConfirm = onClose,
                modifier = Modifier.fillMaxWidth(),
            )
        }
    }
}
