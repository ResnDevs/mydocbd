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
import java.time.LocalDate

/* ── Radiology / Imaging (order + perform + report + sign + cancel) ────────── */

private val MODALITIES = listOf("xray", "ultrasound", "ct", "mri", "ecg", "mammography", "other")
private val IMAGING_PRIORITIES = listOf("routine", "urgent")

@Composable
fun ImagingOrdersScreen(repo: DynamicRepository) {
    val remote = rememberRemote("imaging-orders") { repo.get("imaging/orders") }
    val patientsRemote = rememberRemote("imaging-patients") { repo.get("patients") }
    val scope = rememberCoroutineScope()

    var patientSearch by remember { mutableStateOf("") }
    var selectedPatientId by remember { mutableStateOf<String?>(null) }
    var modality by remember { mutableStateOf("xray") }
    var priority by remember { mutableStateOf("routine") }
    var studyName by remember { mutableStateOf("") }
    var bodyPart by remember { mutableStateOf("") }
    var clinicalNotes by remember { mutableStateOf("") }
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

    val createOrder = rememberAction(onDone = remote.reload) {
        val pid = activePatientId ?: return@rememberAction Result.failure(IllegalArgumentException("Select a patient first."))
        repo.post(
            "imaging/orders",
            buildJsonObject {
                put("patientId", pid)
                put("modality", modality)
                put("priority", priority)
                put("studyName", studyName.trim())
                if (bodyPart.isNotBlank()) put("bodyPart", bodyPart.trim())
                if (clinicalNotes.isNotBlank()) put("clinicalNotes", clinicalNotes.trim())
            },
        ).map {
            studyName = ""; bodyPart = ""; clinicalNotes = ""
            "Imaging study ordered."
        }
    }

    MdScreen {
        createOrder.message?.let { MdBanner(it, if (createOrder.failed) MdTone.Danger else MdTone.Success, onDismiss = createOrder.clear) }
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdCard {
            MdCardHeader("Order imaging study")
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
                Text("Modality", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                MdChips(MODALITIES, modality, { modality = it }, labels = ::humanizeKey)
                Text("Priority", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                MdChips(IMAGING_PRIORITIES, priority, { priority = it }, labels = ::humanizeKey)
                MdField("Study name", studyName, { studyName = it }, placeholder = "e.g. Chest X-Ray PA view")
                MdField("Body part (optional)", bodyPart, { bodyPart = it }, placeholder = "Chest")
                MdField("Clinical notes (optional)", clinicalNotes, { clinicalNotes = it }, lines = 2)
                MdPrimaryButton(
                    "Order study",
                    createOrder.run,
                    Modifier.fillMaxWidth(),
                    enabled = activePatientId != null && studyName.trim().length >= 2,
                    loading = createOrder.running,
                )
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val orders = remote.data.findRows(collection = "orders").filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Imaging worklist", badge = { MdBadge("${orders.size}") })
                if (orders.isEmpty()) {
                    MdEmptyState("No imaging ordered")
                } else {
                    orders.forEach { o ->
                        val id = o.firstText("id")
                        val status = o.firstText("status") ?: "ordered"
                        MdRow(
                            title = o.firstText("studyName") ?: "Imaging",
                            subtitle = listOfNotNull(o.firstText("patient.name"), o.firstText("modality")?.let(::humanizeKey)).joinToString(" · ").ifBlank { null },
                            meta = o.firstText("createdAt"),
                            badge = { MdBadge(humanizeKey(status), toneFor(status)) },
                            detail = {
                                if (id != null) {
                                    ImagingOrderActions(
                                        status = status,
                                        existingFindings = o.firstText("findings") ?: "",
                                        existingImpression = o.firstText("impression") ?: "",
                                        clinicalNotes = o.firstText("clinicalNotes"),
                                        onPerform = { notes, ref ->
                                            scope.launch {
                                                repo.post(
                                                    "imaging/orders/$id/perform",
                                                    buildJsonObject {
                                                        if (notes.isNotBlank()) put("technicianNotes", notes.trim())
                                                        if (ref.isNotBlank()) put("studyRef", ref.trim())
                                                    },
                                                ).fold(
                                                    { banner = "Marked performed."; bannerError = false; remote.reload() },
                                                    { banner = it.message ?: "Could not mark performed."; bannerError = true },
                                                )
                                            }
                                        },
                                        onReport = { findings, impression ->
                                            scope.launch {
                                                repo.put(
                                                    "imaging/orders/$id/report",
                                                    buildJsonObject {
                                                        put("findings", findings.trim())
                                                        put("impression", impression.trim())
                                                    },
                                                ).fold(
                                                    { banner = "Radiology report saved."; bannerError = false; remote.reload() },
                                                    { banner = it.message ?: "Could not save report."; bannerError = true },
                                                )
                                            }
                                        },
                                        onSign = {
                                            scope.launch {
                                                repo.post("imaging/orders/$id/sign").fold(
                                                    { banner = "Report signed and released."; bannerError = false; remote.reload() },
                                                    { banner = it.message ?: "Could not sign."; bannerError = true },
                                                )
                                            }
                                        },
                                        onCancel = {
                                            scope.launch {
                                                repo.post("imaging/orders/$id/cancel").fold(
                                                    { banner = "Imaging order cancelled."; bannerError = false; remote.reload() },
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
private fun ImagingOrderActions(
    status: String,
    existingFindings: String,
    existingImpression: String,
    clinicalNotes: String?,
    onPerform: (String, String) -> Unit,
    onReport: (String, String) -> Unit,
    onSign: () -> Unit,
    onCancel: () -> Unit,
) {
    var techNotes by remember { mutableStateOf("") }
    var studyRef by remember { mutableStateOf("") }
    var findings by remember(existingFindings) { mutableStateOf(existingFindings) }
    var impression by remember(existingImpression) { mutableStateOf(existingImpression) }

    Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
        clinicalNotes?.let { MdKeyValue("Clinical notes", it) }
        if (status == "signed") {
            if (existingFindings.isNotBlank()) MdKeyValue("Findings", existingFindings)
            if (existingImpression.isNotBlank()) MdKeyValue("Impression", existingImpression)
        }
        if (status == "ordered") {
            MdField("Technician notes (optional)", techNotes, { techNotes = it })
            MdField("Study reference (optional)", studyRef, { studyRef = it })
            Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2), modifier = Modifier.fillMaxWidth()) {
                MdPrimaryButton("Mark performed", { onPerform(techNotes, studyRef) }, Modifier.weight(1f))
                MdConfirmButton(
                    text = "Cancel",
                    confirmTitle = "Cancel imaging order?",
                    confirmBody = "This cancels the order before it is performed.",
                    onConfirm = onCancel,
                    modifier = Modifier.weight(1f),
                )
            }
        }
        if (status == "performed" || status == "reported") {
            MdField("Findings (min 3 chars)", findings, { findings = it }, lines = 3)
            MdField("Impression (min 3 chars)", impression, { impression = it }, lines = 2)
            MdPrimaryButton(
                if (status == "reported") "Update report" else "Save report",
                { onReport(findings, impression) },
                Modifier.fillMaxWidth(),
                enabled = findings.trim().length >= 3 && impression.trim().length >= 3,
            )
        }
        if (status == "reported") {
            MdConfirmButton(
                text = "Sign & release report",
                confirmTitle = "Sign and release report?",
                confirmBody = "Once signed, the report becomes final and visible to the patient.",
                onConfirm = onSign,
                modifier = Modifier.fillMaxWidth(),
            )
        }
    }
}

/* ── Blood Cold-Chain Storage (fridges + temperature readings) ─────────────── */

private val FRIDGE_KINDS = listOf("red_cells", "platelets", "plasma")

@Composable
fun BloodStorageScreen(repo: DynamicRepository) {
    val remote = rememberRemote("blood-fridges") { repo.get("blood/fridges") }
    val scope = rememberCoroutineScope()

    var name by remember { mutableStateOf("") }
    var kind by remember { mutableStateOf("red_cells") }
    var location by remember { mutableStateOf("") }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    val createFridge = rememberAction(onDone = remote.reload) {
        repo.post(
            "blood/fridges",
            buildJsonObject {
                put("name", name.trim())
                put("kind", kind)
                if (location.isNotBlank()) put("location", location.trim())
            },
        ).map {
            name = ""; location = ""
            "Blood storage fridge added."
        }
    }

    MdScreen {
        createFridge.message?.let { MdBanner(it, if (createFridge.failed) MdTone.Danger else MdTone.Success, onDismiss = createFridge.clear) }
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdCard {
            MdCardHeader("Register blood fridge")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                Text("Component type", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                MdChips(FRIDGE_KINDS, kind, { kind = it }, labels = ::humanizeKey)
                MdField("Fridge name", name, { name = it }, placeholder = "e.g. Red Cell Fridge A")
                MdField("Location (optional)", location, { location = it }, placeholder = "Blood Bank Room 1")
                MdPrimaryButton(
                    "Add fridge",
                    createFridge.run,
                    Modifier.fillMaxWidth(),
                    enabled = name.trim().isNotEmpty(),
                    loading = createFridge.running,
                )
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val fridges = remote.data.findRows(collection = "fridges").filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Blood storage fridges", badge = { MdBadge("${fridges.size}") })
                if (fridges.isEmpty()) {
                    MdEmptyState("No blood fridges registered")
                } else {
                    fridges.forEach { f ->
                        val id = f.firstText("id")
                        val fName = f.firstText("name") ?: "Fridge"
                        val fKind = f.firstText("kind") ?: "red_cells"
                        val lastC = f.firstText("lastReading.celsius")
                        val inRange = f.bool("lastReading.inRange")
                        val due = f.bool("readingDue") == true
                        MdRow(
                            title = fName,
                            subtitle = listOfNotNull(humanizeKey(fKind), f.firstText("location"), "${f.int("units") ?: 0} units").joinToString(" · "),
                            meta = f.firstText("lastReading.readAt")?.let { "Last reading: $it" } ?: "No reading recorded",
                            trailing = lastC?.let { "$it °C" },
                            badge = {
                                when {
                                    inRange == false -> MdBadge("Out of range", MdTone.Danger)
                                    due -> MdBadge("Reading due", MdTone.Warning)
                                    inRange == true -> MdBadge("In range", MdTone.Success)
                                }
                            },
                            detail = {
                                if (id != null) {
                                    FridgeReadingForm(
                                        rangeText = "${f.firstText("range.min") ?: ""} to ${f.firstText("range.max") ?: ""} °C",
                                        onRecord = { celsius, note ->
                                            scope.launch {
                                                repo.post(
                                                    "blood/fridges/$id/readings",
                                                    buildJsonObject {
                                                        put("celsius", celsius)
                                                        if (note.isNotBlank()) put("note", note.trim())
                                                    },
                                                ).fold(
                                                    { res ->
                                                        val held = res.int("held") ?: 0
                                                        banner = if (held > 0) "Out-of-range reading saved; $held unit(s) placed on hold." else "Temperature reading recorded."
                                                        bannerError = false
                                                        remote.reload()
                                                    },
                                                    { banner = it.message ?: "Could not save reading."; bannerError = true },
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
private fun FridgeReadingForm(rangeText: String, onRecord: (Double, String) -> Unit) {
    var tempStr by remember { mutableStateOf("") }
    var note by remember { mutableStateOf("") }
    val parsed = tempStr.trim().toDoubleOrNull()

    Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
        MdKeyValue("Allowed range", rangeText)
        MdField("Temperature (°C)", tempStr, { tempStr = it }, placeholder = "e.g. 4.2")
        MdField("Note (required if out of range)", note, { note = it }, lines = 2)
        MdPrimaryButton(
            "Record reading",
            { if (parsed != null) { onRecord(parsed, note); tempStr = ""; note = "" } },
            Modifier.fillMaxWidth(),
            enabled = parsed != null && parsed in -90.0..60.0,
        )
    }
}

/* ── Lab Quality Control (lots + record Westgard run) ──────────────────────── */

@Composable
fun LabQcScreen(repo: DynamicRepository) {
    val remote = rememberRemote("lab-qc-lots") { repo.get("lab/qc/lots") }
    var selectedLotId by remember { mutableStateOf<String?>(null) }
    var valueStr by remember { mutableStateOf("") }
    var note by remember { mutableStateOf("") }

    val lots = remote.data.findRows(collection = "lots").filterIsInstance<JsonObject>()
    val activeLotId = selectedLotId ?: lots.firstOrNull()?.firstText("id")

    val recordRun = rememberAction(onDone = remote.reload) {
        val lid = activeLotId ?: return@rememberAction Result.failure(IllegalArgumentException("Select a control lot first."))
        val v = valueStr.trim().toDoubleOrNull()
            ?: return@rememberAction Result.failure(IllegalArgumentException("Enter a numeric QC value."))
        repo.post(
            "lab/qc/runs",
            buildJsonObject {
                put("lotId", lid)
                put("value", v)
                if (note.isNotBlank()) put("note", note.trim())
            },
        ).map { res ->
            valueStr = ""; note = ""
            val verdict = res.firstText("verdict") ?: "recorded"
            val z = res.firstText("z") ?: ""
            "QC run saved — verdict: ${humanizeKey(verdict)} (z = $z)."
        }
    }

    MdScreen {
        recordRun.message?.let { MdBanner(it, if (recordRun.failed) MdTone.Danger else MdTone.Success, onDismiss = recordRun.clear) }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            if (lots.isNotEmpty()) {
                MdCard {
                    MdCardHeader("Record QC run")
                    Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                        Text("Control lot", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        MdChips(
                            options = lots.mapNotNull { it.firstText("id") },
                            selected = activeLotId,
                            onSelect = { selectedLotId = it },
                            labels = { lid ->
                                val l = lots.firstOrNull { it.firstText("id") == lid }
                                "${l?.firstText("test") ?: "Test"} · L${l?.firstText("level") ?: ""} (${l?.firstText("lotNo") ?: ""})"
                            },
                        )
                        MdField("Measured value", valueStr, { valueStr = it }, placeholder = "e.g. 12.4")
                        MdField("Note (optional)", note, { note = it })
                        MdPrimaryButton(
                            "Record QC run",
                            recordRun.run,
                            Modifier.fillMaxWidth(),
                            enabled = activeLotId != null && valueStr.trim().toDoubleOrNull() != null,
                            loading = recordRun.running,
                        )
                    }
                }
            }

            MdCard {
                MdCardHeader("Active QC lots", badge = { MdBadge("${lots.size}") })
                if (lots.isEmpty()) {
                    MdEmptyState("No QC lots configured", "Create control lots on the web console to start recording runs.")
                } else {
                    lots.forEach { l ->
                        val verdict = l.firstText("latest.verdict")
                        MdRow(
                            title = l.firstText("test") ?: "Control lot",
                            subtitle = "Lot ${l.firstText("lotNo") ?: ""} · Level ${l.firstText("level") ?: ""} · Target ${l.firstText("mean") ?: ""} ± ${l.firstText("sd") ?: ""}",
                            meta = l.firstText("latest.at")?.let { "Latest: $it" } ?: "No runs yet",
                            trailing = l.firstText("latest.value"),
                            badge = verdict?.let { v -> { MdBadge(humanizeKey(v), toneFor(v)) } },
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}

/* ── Staff self-service: My Leave & My Loans ───────────────────────────────── */

private val LEAVE_KINDS = listOf("casual", "sick", "earned", "maternity", "unpaid")

@Composable
fun MyLeaveScreen(repo: DynamicRepository) {
    val remote = rememberRemote("my-leave") { repo.get("me/leave") }
    val scope = rememberCoroutineScope()

    var kind by remember { mutableStateOf("casual") }
    var fromDate by remember { mutableStateOf(LocalDate.now().plusDays(1).toString()) }
    var toDate by remember { mutableStateOf(LocalDate.now().plusDays(1).toString()) }
    var reason by remember { mutableStateOf("") }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    val submitLeave = rememberAction(onDone = remote.reload) {
        repo.post(
            "me/leave",
            buildJsonObject {
                put("kind", kind)
                put("fromDate", fromDate.trim())
                put("toDate", toDate.trim())
                put("reason", reason.trim())
            },
        ).map {
            reason = ""
            "Leave request submitted."
        }
    }

    MdScreen {
        submitLeave.message?.let { MdBanner(it, if (submitLeave.failed) MdTone.Danger else MdTone.Success, onDismiss = submitLeave.clear) }
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdCard {
            MdCardHeader("Request leave")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                Text("Leave type", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                MdChips(LEAVE_KINDS, kind, { kind = it }, labels = ::humanizeKey)
                Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2), modifier = Modifier.fillMaxWidth()) {
                    MdField("From", fromDate, { fromDate = it }, Modifier.weight(1f), placeholder = "YYYY-MM-DD")
                    MdField("To", toDate, { toDate = it }, Modifier.weight(1f), placeholder = "YYYY-MM-DD")
                }
                MdField("Reason (min 3 chars)", reason, { reason = it }, lines = 2)
                MdPrimaryButton(
                    "Submit leave request",
                    submitLeave.run,
                    Modifier.fillMaxWidth(),
                    enabled = fromDate.trim().length == 10 && toDate.trim().length == 10 && reason.trim().length >= 3,
                    loading = submitLeave.running,
                )
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows(collection = "requests").filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("My leave requests", badge = { MdBadge("${rows.size}") })
                if (rows.isEmpty()) {
                    MdEmptyState("No leave requested")
                } else {
                    rows.forEach { r ->
                        val id = r.firstText("id")
                        val status = r.firstText("status") ?: "pending"
                        MdRow(
                            title = humanizeKey(r.firstText("kind") ?: "leave"),
                            subtitle = "${r.firstText("fromDate") ?: ""} → ${r.firstText("toDate") ?: ""} (${r.firstText("days") ?: ""}d)",
                            meta = r.firstText("reason"),
                            badge = { MdBadge(humanizeKey(status), toneFor(status)) },
                            detail = if (status == "pending" && id != null) {
                                {
                                    MdConfirmButton(
                                        text = "Withdraw request",
                                        confirmTitle = "Withdraw leave request?",
                                        confirmBody = "This cancels your pending leave request.",
                                        onConfirm = {
                                            scope.launch {
                                                repo.post("me/leave/$id/cancel").fold(
                                                    { banner = "Leave request withdrawn."; bannerError = false; remote.reload() },
                                                    { banner = it.message ?: "Could not withdraw."; bannerError = true },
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

private val LOAN_KINDS = listOf("loan", "advance")
private val PAYOUT_METHODS = listOf("cash", "bank", "bkash", "nagad")

@Composable
fun MyLoansScreen(repo: DynamicRepository) {
    val remote = rememberRemote("my-loans") { repo.get("me/loans") }

    var kind by remember { mutableStateOf("advance") }
    var payoutMethod by remember { mutableStateOf("cash") }
    var principal by remember { mutableStateOf("") }
    var instalment by remember { mutableStateOf("") }
    var reason by remember { mutableStateOf("") }

    val submitLoan = rememberAction(onDone = remote.reload) {
        val p = principal.trim().toIntOrNull()
            ?: return@rememberAction Result.failure(IllegalArgumentException("Enter a whole BDT amount."))
        val inst = if (kind == "advance") p else instalment.trim().toIntOrNull()
        if (inst == null || inst < 1) {
            return@rememberAction Result.failure(IllegalArgumentException("Enter a monthly instalment in BDT."))
        }
        repo.post(
            "me/loans",
            buildJsonObject {
                put("kind", kind)
                put("principalBdt", p)
                if (kind == "loan") put("instalmentBdt", inst)
                put("reason", reason.trim())
                put("payoutMethod", payoutMethod)
            },
        ).map {
            principal = ""; instalment = ""; reason = ""
            "Loan / advance request submitted for approval."
        }
    }

    MdScreen {
        submitLoan.message?.let { MdBanner(it, if (submitLoan.failed) MdTone.Danger else MdTone.Success, onDismiss = submitLoan.clear) }

        MdCard {
            MdCardHeader("Request loan or salary advance")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                Text("Type", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                MdChips(LOAN_KINDS, kind, { kind = it }, labels = ::humanizeKey)
                Text("Payout method", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                MdChips(PAYOUT_METHODS, payoutMethod, { payoutMethod = it }, labels = ::humanizeKey)
                MdField("Amount (BDT)", principal, { principal = it }, numeric = true)
                if (kind == "loan") {
                    MdField("Monthly instalment (BDT)", instalment, { instalment = it }, numeric = true)
                }
                MdField("Reason (min 3 chars)", reason, { reason = it }, lines = 2)
                MdPrimaryButton(
                    "Submit request",
                    submitLoan.run,
                    Modifier.fillMaxWidth(),
                    enabled = (principal.trim().toIntOrNull() ?: 0) >= 1 && reason.trim().length >= 3 && (kind == "advance" || (instalment.trim().toIntOrNull() ?: 0) >= 1),
                    loading = submitLoan.running,
                )
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows(collection = "loans").filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("My loans & advances", badge = { MdBadge("${rows.size}") })
                if (rows.isEmpty()) {
                    MdEmptyState("No loans or advances")
                } else {
                    rows.forEach { l ->
                        val status = l.firstText("status") ?: "requested"
                        MdRow(
                            title = "${humanizeKey(l.firstText("kind") ?: "loan")} · ৳${l.firstText("principalBdt") ?: "0"}",
                            subtitle = "Outstanding: ৳${l.firstText("outstandingBdt") ?: "0"} · Repaid: ৳${l.firstText("repaidBdt") ?: "0"}",
                            meta = l.firstText("reason"),
                            badge = { MdBadge(humanizeKey(status), toneFor(status)) },
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}
