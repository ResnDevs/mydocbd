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

/* ── HR Employees (add + search + enable/disable) ──────────────────────────── */

private val EMP_PAY_METHODS = listOf("cash", "bank", "bkash", "nagad")

@Composable
fun HrEmployeesScreen(repo: DynamicRepository) {
    val remote = rememberRemote("hr-employees") { repo.get("hr/employees") }
    val scope = rememberCoroutineScope()

    var name by remember { mutableStateOf("") }
    var designation by remember { mutableStateOf("") }
    var department by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var joinedAt by remember { mutableStateOf(LocalDate.now().toString()) }
    var basicBdt by remember { mutableStateOf("") }
    var allowancesBdt by remember { mutableStateOf("0") }
    var payMethod by remember { mutableStateOf("cash") }
    var search by remember { mutableStateOf("") }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    val addEmployee = rememberAction(onDone = remote.reload) {
        val basic = basicBdt.trim().toIntOrNull()
            ?: return@rememberAction Result.failure(IllegalArgumentException("Enter basic salary in BDT."))
        repo.post(
            "hr/employees",
            buildJsonObject {
                put("name", name.trim())
                put("designation", designation.trim())
                if (department.isNotBlank()) put("department", department.trim())
                if (phone.isNotBlank()) put("phone", phone.trim())
                put("joinedAt", joinedAt.trim())
                put("basicBdt", basic)
                put("allowancesBdt", allowancesBdt.trim().toIntOrNull() ?: 0)
                put("payMethod", payMethod)
            },
        ).map {
            name = ""; designation = ""; department = ""; phone = ""; basicBdt = ""; allowancesBdt = "0"
            "Employee added."
        }
    }

    MdScreen {
        addEmployee.message?.let { MdBanner(it, if (addEmployee.failed) MdTone.Danger else MdTone.Success, onDismiss = addEmployee.clear) }
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdCard {
            MdCardHeader("Add employee")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                MdField("Full name", name, { name = it })
                Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2), modifier = Modifier.fillMaxWidth()) {
                    MdField("Designation", designation, { designation = it }, Modifier.weight(1f), placeholder = "Staff Nurse")
                    MdField("Department", department, { department = it }, Modifier.weight(1f), placeholder = "ICU")
                }
                Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2), modifier = Modifier.fillMaxWidth()) {
                    MdField("Phone (optional)", phone, { phone = it }, Modifier.weight(1f), numeric = true)
                    MdField("Joined", joinedAt, { joinedAt = it }, Modifier.weight(1f), placeholder = "YYYY-MM-DD")
                }
                Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2), modifier = Modifier.fillMaxWidth()) {
                    MdField("Basic (BDT)", basicBdt, { basicBdt = it }, Modifier.weight(1f), numeric = true)
                    MdField("Allowances (BDT)", allowancesBdt, { allowancesBdt = it }, Modifier.weight(1f), numeric = true)
                }
                Text("Pay method", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                MdChips(EMP_PAY_METHODS, payMethod, { payMethod = it }, labels = ::humanizeKey)
                MdPrimaryButton(
                    "Add employee",
                    addEmployee.run,
                    Modifier.fillMaxWidth(),
                    enabled = name.trim().length >= 2 && designation.trim().length >= 2 && joinedAt.trim().length == 10 && basicBdt.trim().toIntOrNull() != null,
                    loading = addEmployee.running,
                )
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val allRows = remote.data.findRows(collection = "employees").filterIsInstance<JsonObject>()
            val q = search.trim().lowercase()
            val rows = if (q.isEmpty()) allRows else allRows.filter { e ->
                listOfNotNull(e.firstText("name"), e.firstText("designation"), e.firstText("department"), e.firstText("phone"))
                    .joinToString(" ").lowercase().contains(q)
            }
            MdCard {
                MdCardHeader("Employees", badge = { MdBadge("${rows.size}") })
                Column(Modifier.padding(horizontal = CcSpace.s4, vertical = CcSpace.s3)) {
                    MdSearchField(search, { search = it }, placeholder = "Search name, designation or department")
                }
                if (rows.isEmpty()) {
                    MdEmptyState("No employees")
                } else {
                    rows.forEach { e ->
                        val id = e.firstText("id")
                        val active = e.bool("active") != false
                        val gross = (e.int("basicBdt") ?: 0) + (e.int("allowancesBdt") ?: 0)
                        MdRow(
                            title = e.firstText("name") ?: "Employee",
                            subtitle = listOfNotNull(e.firstText("designation"), e.firstText("department")).joinToString(" · ").ifBlank { null },
                            meta = listOfNotNull(e.firstText("phone"), e.firstText("joinedAt")?.let { "Joined $it" }).joinToString(" · ").ifBlank { null },
                            trailing = "৳$gross",
                            badge = { MdBadge(if (active) "Active" else "Inactive", if (active) MdTone.Success else MdTone.Neutral) },
                            detail = {
                                if (id != null) {
                                    Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                                        MdKeyValue("Basic / Allowances", "৳${e.int("basicBdt") ?: 0} / ৳${e.int("allowancesBdt") ?: 0}")
                                        e.firstText("pay.method")?.let { MdKeyValue("Pay method", humanizeKey(it)) }
                                        MdConfirmButton(
                                            text = if (active) "Deactivate employee" else "Reactivate employee",
                                            confirmTitle = if (active) "Deactivate ${e.firstText("name") ?: "employee"}?" else "Reactivate employee?",
                                            confirmBody = if (active) "Inactive employees are excluded from future payroll runs." else "Active employees are included in payroll.",
                                            onConfirm = {
                                                scope.launch {
                                                    repo.patch("hr/employees/$id", buildJsonObject { put("active", !active) }).fold(
                                                        { banner = "Employee updated."; bannerError = false; remote.reload() },
                                                        { banner = it.message ?: "Update failed."; bannerError = true },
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

/* ── HR Shift Roster (assign + remove) ─────────────────────────────────────── */

private val ROSTER_SHIFTS = listOf("morning", "evening", "night")

@Composable
fun HrRosterScreen(repo: DynamicRepository) {
    val today = LocalDate.now()
    val toDate = today.plusDays(14)
    val remote = rememberRemote("hr-roster") { repo.get("hr/roster?from=$today&to=$toDate") }
    val empRemote = rememberRemote("hr-roster-emp") { repo.get("hr/employees") }
    val scope = rememberCoroutineScope()

    var selectedEmpId by remember { mutableStateOf<String?>(null) }
    var dateStr by remember { mutableStateOf(today.toString()) }
    var shift by remember { mutableStateOf("morning") }
    var note by remember { mutableStateOf("") }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    val employees = empRemote.data.findRows(collection = "employees").filterIsInstance<JsonObject>()
    val activeEmpId = selectedEmpId ?: employees.firstOrNull()?.firstText("id")

    val assignShift = rememberAction(onDone = remote.reload) {
        val eid = activeEmpId ?: return@rememberAction Result.failure(IllegalArgumentException("Select an employee first."))
        repo.post(
            "hr/roster",
            buildJsonObject {
                put("employeeId", eid)
                put("date", dateStr.trim())
                put("shift", shift)
                if (note.isNotBlank()) put("note", note.trim())
            },
        ).map {
            note = ""
            "Shift assigned."
        }
    }

    MdScreen {
        assignShift.message?.let { MdBanner(it, if (assignShift.failed) MdTone.Danger else MdTone.Success, onDismiss = assignShift.clear) }
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdCard {
            MdCardHeader("Assign shift")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                if (employees.isEmpty()) {
                    Text("Add employees first before scheduling shifts.", fontSize = CcType.sm, color = MaterialTheme.colorScheme.onSurfaceVariant)
                } else {
                    Text("Employee", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    MdChips(
                        options = employees.mapNotNull { it.firstText("id") },
                        selected = activeEmpId,
                        onSelect = { selectedEmpId = it },
                        labels = { eid -> employees.firstOrNull { it.firstText("id") == eid }?.firstText("name") ?: eid },
                    )
                    Text("Shift", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    MdChips(ROSTER_SHIFTS, shift, { shift = it }, labels = ::humanizeKey)
                    MdField("Date", dateStr, { dateStr = it }, placeholder = "YYYY-MM-DD")
                    MdField("Note (optional)", note, { note = it })
                    MdPrimaryButton(
                        "Assign shift",
                        assignShift.run,
                        Modifier.fillMaxWidth(),
                        enabled = activeEmpId != null && dateStr.trim().length == 10,
                        loading = assignShift.running,
                    )
                }
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows(collection = "shifts").filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Shift roster (next 14 days)", badge = { MdBadge("${rows.size}") })
                if (rows.isEmpty()) {
                    MdEmptyState("No shifts rostered")
                } else {
                    rows.forEach { s ->
                        val id = s.firstText("id")
                        val onLeave = s.bool("onLeave") == true
                        MdRow(
                            title = s.firstText("employee.name") ?: "Employee",
                            subtitle = listOfNotNull(s.firstText("shift")?.let(::humanizeKey), s.firstText("ward.name"), s.firstText("note")).joinToString(" · "),
                            meta = s.firstText("date"),
                            badge = if (onLeave) ({ MdBadge("On leave", MdTone.Danger) }) else null,
                            detail = if (id != null) {
                                {
                                    MdConfirmButton(
                                        text = "Remove shift",
                                        confirmTitle = "Remove this shift?",
                                        confirmBody = "This deletes the scheduled shift from the roster.",
                                        onConfirm = {
                                            scope.launch {
                                                repo.delete("hr/roster/$id").fold(
                                                    { banner = "Shift removed."; bannerError = false; remote.reload() },
                                                    { banner = it.message ?: "Could not remove."; bannerError = true },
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

/* ── Blood Bank Units (receive + screen + discard) ─────────────────────────── */

private val BLOOD_GROUPS = listOf("A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-")
private val BLOOD_COMPONENTS = listOf("whole_blood", "packed_red_cells", "platelets", "plasma", "cryoprecipitate")

@Composable
fun BloodUnitsScreen(repo: DynamicRepository) {
    val remote = rememberRemote("blood-units") { repo.get("blood/units") }
    val scope = rememberCoroutineScope()

    var unitNo by remember { mutableStateOf("") }
    var bloodGroup by remember { mutableStateOf("O+") }
    var component by remember { mutableStateOf("whole_blood") }
    var volumeMl by remember { mutableStateOf("450") }
    var donorName by remember { mutableStateOf("") }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    val receiveUnit = rememberAction(onDone = remote.reload) {
        val vol = volumeMl.trim().toIntOrNull()
            ?: return@rememberAction Result.failure(IllegalArgumentException("Enter volume in ml."))
        repo.post(
            "blood/units",
            buildJsonObject {
                put("unitNo", unitNo.trim().uppercase())
                put("bloodGroup", bloodGroup)
                put("component", component)
                put("volumeMl", vol)
                put("collectedAt", Instant.now().toString())
                if (donorName.isNotBlank()) put("donorName", donorName.trim())
            },
        ).map {
            unitNo = ""; donorName = ""
            "Blood unit received into quarantine."
        }
    }

    MdScreen {
        receiveUnit.message?.let { MdBanner(it, if (receiveUnit.failed) MdTone.Danger else MdTone.Success, onDismiss = receiveUnit.clear) }
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdCard {
            MdCardHeader("Receive blood unit")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2), modifier = Modifier.fillMaxWidth()) {
                    MdField("Unit no.", unitNo, { unitNo = it }, Modifier.weight(1f), placeholder = "BB-2026-001")
                    MdField("Volume (ml)", volumeMl, { volumeMl = it }, Modifier.weight(1f), numeric = true)
                }
                Text("Blood group", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                MdChips(BLOOD_GROUPS, bloodGroup, { bloodGroup = it })
                Text("Component", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                MdChips(BLOOD_COMPONENTS, component, { component = it }, labels = ::humanizeKey)
                MdField("Donor name (optional)", donorName, { donorName = it })
                MdPrimaryButton(
                    "Receive into quarantine",
                    receiveUnit.run,
                    Modifier.fillMaxWidth(),
                    enabled = unitNo.trim().isNotEmpty() && (volumeMl.trim().toIntOrNull() ?: 0) in 10..1000,
                    loading = receiveUnit.running,
                )
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val units = remote.data.findRows(collection = "units").filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Blood units", badge = { MdBadge("${units.size}") })
                if (units.isEmpty()) {
                    MdEmptyState("No units in stock")
                } else {
                    units.forEach { u ->
                        val id = u.firstText("id")
                        val status = u.firstText("status") ?: "quarantine"
                        val onHold = u.bool("onHold") == true
                        MdRow(
                            title = u.firstText("unitNo") ?: "Unit",
                            subtitle = listOfNotNull(u.firstText("component")?.let(::humanizeKey), "${u.int("volumeMl") ?: 0} ml", u.firstText("fridge.name")).joinToString(" · "),
                            meta = u.firstText("expiresAt")?.let { "Expires: $it" },
                            trailing = u.firstText("bloodGroup"),
                            badge = {
                                if (onHold) MdBadge("On hold", MdTone.Danger)
                                else MdBadge(humanizeKey(status), toneFor(status))
                            },
                            detail = {
                                if (id != null) {
                                    BloodUnitActions(
                                        status = status,
                                        donorName = u.firstText("donorName"),
                                        onScreenAllNeg = {
                                            scope.launch {
                                                repo.post(
                                                    "blood/units/$id/screen",
                                                    buildJsonObject {
                                                        put("hiv", "negative")
                                                        put("hbsag", "negative")
                                                        put("hcv", "negative")
                                                        put("syphilis", "negative")
                                                        put("malaria", "negative")
                                                    },
                                                ).fold(
                                                    { banner = "Screening passed — unit is now available."; bannerError = false; remote.reload() },
                                                    { banner = it.message ?: "Screening failed."; bannerError = true },
                                                )
                                            }
                                        },
                                        onDiscard = { reason ->
                                            scope.launch {
                                                repo.post(
                                                    "blood/units/$id/discard",
                                                    buildJsonObject { put("reason", reason.trim()) },
                                                ).fold(
                                                    { banner = "Unit discarded."; bannerError = false; remote.reload() },
                                                    { banner = it.message ?: "Discard failed."; bannerError = true },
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
private fun BloodUnitActions(
    status: String,
    donorName: String?,
    onScreenAllNeg: () -> Unit,
    onDiscard: (String) -> Unit,
) {
    var discardReason by remember { mutableStateOf("") }
    Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
        donorName?.let { MdKeyValue("Donor", it) }
        if (status == "quarantine") {
            MdConfirmButton(
                text = "Record all-negative screening",
                confirmTitle = "Mark all 5 screening tests negative?",
                confirmBody = "HIV, HBsAg, HCV, Syphilis, and Malaria will be recorded negative and the unit moved to available.",
                onConfirm = onScreenAllNeg,
                modifier = Modifier.fillMaxWidth(),
            )
        }
        if (status in setOf("quarantine", "available", "reserved")) {
            MdField("Discard reason (min 3 chars)", discardReason, { discardReason = it })
            MdConfirmButton(
                text = "Discard unit",
                confirmTitle = "Discard this blood unit?",
                confirmBody = "This permanently removes the unit from usable stock.",
                onConfirm = { onDiscard(discardReason); discardReason = "" },
                enabled = discardReason.trim().length >= 3,
                modifier = Modifier.fillMaxWidth(),
            )
        }
    }
}

/* ── Biomedical Equipment Register (add + report fault + record service) ───── */

private val SERVICE_KINDS = listOf("preventive", "repair", "calibration", "inspection")

@Composable
fun EquipmentRegisterScreen(repo: DynamicRepository) {
    val remote = rememberRemote("equipment-register") { repo.get("equipment") }
    val scope = rememberCoroutineScope()

    var name by remember { mutableStateOf("") }
    var category by remember { mutableStateOf("diagnostic") }
    var model by remember { mutableStateOf("") }
    var serialNo by remember { mutableStateOf("") }
    var location by remember { mutableStateOf("") }
    var intervalDays by remember { mutableStateOf("180") }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    val addEquip = rememberAction(onDone = remote.reload) {
        repo.post(
            "equipment",
            buildJsonObject {
                put("name", name.trim())
                put("category", category.trim().ifBlank { "general" })
                if (model.isNotBlank()) put("model", model.trim())
                if (serialNo.isNotBlank()) put("serialNo", serialNo.trim())
                if (location.isNotBlank()) put("location", location.trim())
                intervalDays.trim().toIntOrNull()?.takeIf { it in 1..3650 }?.let { put("serviceIntervalDays", it) }
            },
        ).map {
            name = ""; model = ""; serialNo = ""; location = ""
            "Equipment registered."
        }
    }

    MdScreen {
        addEquip.message?.let { MdBanner(it, if (addEquip.failed) MdTone.Danger else MdTone.Success, onDismiss = addEquip.clear) }
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdCard {
            MdCardHeader("Register biomedical equipment")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                MdField("Equipment name", name, { name = it }, placeholder = "e.g. Ventilator Dräger Evita")
                Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2), modifier = Modifier.fillMaxWidth()) {
                    MdField("Category", category, { category = it }, Modifier.weight(1f))
                    MdField("Location", location, { location = it }, Modifier.weight(1f), placeholder = "ICU")
                }
                Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2), modifier = Modifier.fillMaxWidth()) {
                    MdField("Model", model, { model = it }, Modifier.weight(1f))
                    MdField("Serial no.", serialNo, { serialNo = it }, Modifier.weight(1f))
                }
                MdField("Service interval (days)", intervalDays, { intervalDays = it }, numeric = true)
                MdPrimaryButton(
                    "Register equipment",
                    addEquip.run,
                    Modifier.fillMaxWidth(),
                    enabled = name.trim().isNotEmpty(),
                    loading = addEquip.running,
                )
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val items = remote.data.findRows(collection = "items").filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Equipment register", badge = { MdBadge("${items.size}") })
                if (items.isEmpty()) {
                    MdEmptyState("No equipment registered")
                } else {
                    items.forEach { eq ->
                        val id = eq.firstText("id")
                        val status = eq.firstText("status") ?: "in_service"
                        val overdue = eq.bool("serviceOverdue") == true
                        MdRow(
                            title = eq.firstText("name") ?: "Equipment",
                            subtitle = listOfNotNull(eq.firstText("location"), eq.firstText("model"), eq.firstText("serialNo")).joinToString(" · ").ifBlank { null },
                            meta = eq.firstText("nextServiceDue")?.let { "Next service: $it" },
                            badge = {
                                if (overdue) MdBadge("Service overdue", MdTone.Danger)
                                else MdBadge(humanizeKey(status), toneFor(status))
                            },
                            detail = {
                                if (id != null && status != "retired") {
                                    EquipmentRowActions(
                                        onReportFault = { notes ->
                                            scope.launch {
                                                repo.post("equipment/$id/faults", buildJsonObject { put("notes", notes.trim()) }).fold(
                                                    { banner = "Fault reported; moved to maintenance."; bannerError = false; remote.reload() },
                                                    { banner = it.message ?: "Could not report fault."; bannerError = true },
                                                )
                                            }
                                        },
                                        onRecordService = { kind, by, cost, notes ->
                                            scope.launch {
                                                repo.post(
                                                    "equipment/$id/service",
                                                    buildJsonObject {
                                                        put("kind", kind)
                                                        if (by.isNotBlank()) put("performedBy", by.trim())
                                                        cost?.let { put("costBdt", it) }
                                                        if (notes.isNotBlank()) put("notes", notes.trim())
                                                    },
                                                ).fold(
                                                    { banner = "Service recorded; equipment returned to service."; bannerError = false; remote.reload() },
                                                    { banner = it.message ?: "Could not record service."; bannerError = true },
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
private fun EquipmentRowActions(
    onReportFault: (String) -> Unit,
    onRecordService: (String, String, Int?, String) -> Unit,
) {
    var faultNotes by remember { mutableStateOf("") }
    var serviceKind by remember { mutableStateOf("repair") }
    var performedBy by remember { mutableStateOf("") }
    var costStr by remember { mutableStateOf("") }
    var serviceNotes by remember { mutableStateOf("") }

    Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
        Text("Report fault", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
        MdField("Fault description (min 3 chars)", faultNotes, { faultNotes = it })
        MdConfirmButton(
            text = "Report fault",
            confirmTitle = "Take equipment out of service?",
            confirmBody = "This marks the equipment under maintenance immediately.",
            onConfirm = { onReportFault(faultNotes); faultNotes = "" },
            enabled = faultNotes.trim().length >= 3,
            modifier = Modifier.fillMaxWidth(),
        )
        HorizontalDivider(color = MaterialTheme.colorScheme.outline)
        Text("Record service / repair", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
        MdChips(SERVICE_KINDS, serviceKind, { serviceKind = it }, labels = ::humanizeKey)
        Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2), modifier = Modifier.fillMaxWidth()) {
            MdField("Engineer / vendor", performedBy, { performedBy = it }, Modifier.weight(1f))
            MdField("Cost (BDT)", costStr, { costStr = it }, Modifier.weight(1f), numeric = true)
        }
        MdField("Service notes (optional)", serviceNotes, { serviceNotes = it })
        MdPrimaryButton(
            "Save service record",
            {
                onRecordService(serviceKind, performedBy, costStr.trim().toIntOrNull(), serviceNotes)
                performedBy = ""; costStr = ""; serviceNotes = ""
            },
            Modifier.fillMaxWidth(),
        )
    }
}
