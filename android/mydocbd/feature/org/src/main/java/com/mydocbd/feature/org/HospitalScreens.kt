package com.mydocbd.feature.org

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Hotel
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.mydocbd.data.DynamicRepository
import com.mydocbd.designsystem.CcRadius
import com.mydocbd.designsystem.CcSpace
import com.mydocbd.designsystem.CcType
import com.mydocbd.ui.*
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

private val WARD_KINDS = listOf("general", "cabin", "icu", "ccu", "hdu", "maternity", "emergency", "isolation")
private val DISCHARGE_TYPES = listOf("recovered", "referred", "dama", "absconded", "expired")

private fun bedTone(status: String?) = when (status) {
    "free" -> MdTone.Success
    "occupied" -> MdTone.Warning
    "blocked" -> MdTone.Danger
    else -> MdTone.Neutral
}

/**
 * The bed board.
 *
 * Grouped by ward and shown as tiles rather than a table: the question is
 * "is there anything free in the ICU", which is a glance, not a read.
 */
@Composable
fun HospitalBoardScreen(repo: DynamicRepository, canWrite: Boolean = true) {
    val overview = rememberRemote("hosp-overview") { repo.get("org/hospital/overview") }
    var wardFilter by remember { mutableStateOf("all") }
    val beds = rememberRemote(wardFilter) {
        repo.get("org/hospital/beds" + if (wardFilter == "all") "" else "?wardId=$wardFilter")
    }
    var admitFor by remember { mutableStateOf<JsonObject?>(null) }
    var note by remember { mutableStateOf<String?>(null) }
    var failed by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    fun refresh() { overview.reload(); beds.reload() }

    MdPageState(overview.loading, overview.error, onRetry = overview.reload) {
        val root = overview.data
        val wards = root.at("wards").list().filterIsInstance<JsonObject>()

        MdScreen {
            note?.let { MdBanner(it, if (failed) MdTone.Danger else MdTone.Success, onDismiss = { note = null }) }

            val kpis = root.at("kpis").list().filterIsInstance<JsonObject>().mapNotNull { k ->
                val l = k.firstText("label") ?: return@mapNotNull null
                val v = k.firstText("value") ?: return@mapNotNull null
                l to v
            }
            if (kpis.isNotEmpty()) MdStatGrid(kpis)

            if (wards.isEmpty()) {
                MdCard {
                    MdEmptyState(
                        "No wards yet",
                        "Add a department, a ward and some beds under Wards & beds, and the board fills in.",
                        Icons.Filled.Hotel,
                    )
                }
                return@MdScreen
            }

            MdChips(
                options = listOf("all") + wards.mapNotNull { it.firstText("id") },
                selected = wardFilter,
                onSelect = { wardFilter = it },
                labels = { id ->
                    if (id == "all") "All wards"
                    else wards.firstOrNull { it.firstText("id") == id }?.let { w ->
                        "${w.firstText("name")} ${w.int("occupied") ?: 0}/${w.int("beds") ?: 0}"
                    } ?: "Ward"
                },
            )

            MdPageState(beds.loading, beds.error, onRetry = beds.reload) {
                val rows = beds.data.findRows().filterIsInstance<JsonObject>()
                rows.groupBy { it.firstText("ward") ?: "Ward" }.forEach { (wardName, wardBeds) ->
                    MdCard {
                        MdCardHeader(
                            wardName,
                            badge = { MdBadge("${wardBeds.count { it.firstText("status") == "occupied" }} of ${wardBeds.size} occupied", MdTone.Warning) },
                        )
                        Column(Modifier.padding(CcSpace.s3), verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                            wardBeds.chunked(2).forEach { pair ->
                                Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                                    pair.forEach { b ->
                                        BedTile(
                                            bed = b,
                                            canWrite = canWrite,
                                            modifier = Modifier.weight(1f),
                                            onAdmit = { admitFor = b },
                                            onAction = { path, body, msg ->
                                                scope.launch {
                                                    repo.post(path, body).fold(
                                                        { note = msg; failed = false },
                                                        { note = it.message; failed = true },
                                                    )
                                                    refresh()
                                                }
                                            },
                                            onStatus = { status ->
                                                scope.launch {
                                                    val id = b.firstText("id") ?: return@launch
                                                    repo.patch(
                                                        "org/hospital/beds/$id",
                                                        buildJsonObject { put("status", status) },
                                                    ).fold(
                                                        { note = "Bed updated."; failed = false },
                                                        { note = it.message; failed = true },
                                                    )
                                                    refresh()
                                                }
                                            },
                                        )
                                    }
                                    if (pair.size == 1) Spacer(Modifier.weight(1f))
                                }
                            }
                        }
                    }
                }
            }
            Spacer(Modifier.height(CcSpace.s8))
        }
    }

    admitFor?.let { bed ->
        AdmitDialog(
            repo = repo,
            bed = bed,
            onDismiss = { admitFor = null },
            onAdmitted = { msg, ok -> admitFor = null; note = msg; failed = !ok; refresh() },
        )
    }
}

@Composable
private fun BedTile(
    bed: JsonObject,
    canWrite: Boolean,
    modifier: Modifier,
    onAdmit: () -> Unit,
    onAction: (String, JsonObject, String) -> Unit,
    onStatus: (String) -> Unit,
) {
    val status = bed.firstText("status") ?: "free"
    val admissionId = bed.firstText("admissionId")
    Column(
        modifier
            .clip(RoundedCornerShape(CcRadius.card))
            .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(CcRadius.card))
            .padding(CcSpace.s3),
        verticalArrangement = Arrangement.spacedBy(CcSpace.s1),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                bed.firstText("label") ?: "—",
                fontWeight = FontWeight.Bold,
                fontSize = CcType.base,
                color = MaterialTheme.colorScheme.onSurface,
                modifier = Modifier.weight(1f),
            )
            MdBadge(status, bedTone(status))
        }
        Text(
            bed.firstText("patient") ?: bed.firstText("dailyRateBdt")?.let { "৳$it/day" } ?: "No tariff",
            fontSize = CcType.sm,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        // A role that cannot write sees the board, not the levers — the server
        // would refuse these anyway, and a button that 403s is worse than none.
        if (!canWrite) return@Column
        when (status) {
            "free" -> TextButton(onClick = onAdmit, contentPadding = PaddingValues(0.dp)) { Text("Admit", fontSize = CcType.sm) }
            "occupied" -> admissionId?.let { id ->
                TextButton(
                    onClick = {
                        onAction(
                            "org/hospital/admissions/$id/discharge",
                            buildJsonObject { put("dischargeType", "recovered") },
                            "Discharged — bed sent for cleaning.",
                        )
                    },
                    contentPadding = PaddingValues(0.dp),
                ) { Text("Discharge", fontSize = CcType.sm) }
            }
            "cleaning" -> TextButton(onClick = { onStatus("free") }, contentPadding = PaddingValues(0.dp)) { Text("Mark clean", fontSize = CcType.sm) }
            "blocked" -> TextButton(onClick = { onStatus("free") }, contentPadding = PaddingValues(0.dp)) { Text("Unblock", fontSize = CcType.sm) }
        }
    }
}

/** Search a patient, then admit them to this bed. Never a typed-in name. */
@Composable
private fun AdmitDialog(
    repo: DynamicRepository,
    bed: JsonObject,
    onDismiss: () -> Unit,
    onAdmitted: (String, Boolean) -> Unit,
) {
    var q by remember { mutableStateOf("") }
    var picked by remember { mutableStateOf<JsonObject?>(null) }
    var reason by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val patients = rememberRemote(q) {
        if (q.length > 2) repo.get("patients/search?q=$q") else repo.get("patients?limit=25")
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Admit to ${bed.firstText("ward")} · ${bed.firstText("label")}") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                val chosen = picked
                if (chosen == null) {
                    MdSearchField(q, { q = it }, "Patient name or mobile")
                    MdPageState(patients.loading, patients.error, onRetry = patients.reload) {
                        val rows = patients.data.findRows().filterIsInstance<JsonObject>()
                        if (rows.isEmpty()) {
                            MdEmptyState("No patient found", "Register them at the desk first.")
                        } else {
                            LazyColumn(Modifier.heightIn(max = 260.dp)) {
                                items(rows) { p ->
                                    MdRow(
                                        title = p.firstText("name") ?: "Patient",
                                        subtitle = listOfNotNull(p.firstText("age")?.let { "$it y" }, p.firstText("sex"), p.firstText("phone")).joinToString(" · "),
                                        onClick = { picked = p },
                                    )
                                }
                            }
                        }
                    }
                } else {
                    Text(
                        "${chosen.firstText("name")} · ${chosen.firstText("age")}${chosen.firstText("sex")} · ${chosen.firstText("phone")}",
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.onSurface,
                    )
                    TextButton(onClick = { picked = null }, contentPadding = PaddingValues(0.dp)) { Text("Change") }
                    MdField("Reason for admission", reason, { reason = it }, placeholder = "Acute appendicitis")
                }
            }
        },
        confirmButton = {
            TextButton(
                enabled = picked != null && !busy,
                onClick = {
                    busy = true
                    scope.launch {
                        repo.post(
                            "org/hospital/admissions",
                            buildJsonObject {
                                put("patientId", picked?.firstText("id") ?: "")
                                put("bedId", bed.firstText("id") ?: "")
                                if (reason.isNotBlank()) put("reason", reason.trim())
                            },
                        ).fold(
                            { onAdmitted("${picked?.firstText("name")} admitted to ${bed.firstText("label")}.", true) },
                            { onAdmitted(it.message ?: "Could not admit.", false) },
                        )
                        busy = false
                    }
                },
            ) { Text(if (busy) "Admitting…" else "Admit") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

/** Current and past stays, with move and discharge. */
@Composable
fun AdmissionsScreen(repo: DynamicRepository, canWrite: Boolean = true) {
    var filter by remember { mutableStateOf("admitted") }
    val list = rememberRemote(filter) { repo.get("org/hospital/admissions?status=$filter") }
    var moving by remember { mutableStateOf<JsonObject?>(null) }
    var closing by remember { mutableStateOf<JsonObject?>(null) }
    var note by remember { mutableStateOf<String?>(null) }
    var failed by remember { mutableStateOf(false) }

    Column(Modifier.fillMaxSize()) {
        Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
            MdChips(
                listOf("admitted", "discharged", "all"),
                filter,
                { filter = it },
                labels = { if (it == "admitted") "In a bed" else humanizeKey(it) },
            )
            note?.let { MdBanner(it, if (failed) MdTone.Danger else MdTone.Success, onDismiss = { note = null }) }
        }
        MdPageState(list.loading, list.error, onRetry = list.reload) {
            val rows = list.data.findRows().filterIsInstance<JsonObject>()
            if (rows.isEmpty()) {
                MdEmptyState("Nothing here yet", "Admissions appear as patients are given a bed.")
            } else {
                LazyColumn {
                    items(rows) { a ->
                        val open = a.firstText("status") == "admitted"
                        MdRow(
                            title = a.firstText("patient") ?: "Patient",
                            subtitle = "${a.firstText("ward")} · ${a.firstText("bed")}",
                            meta = a.firstText("reason", "diagnosis"),
                            trailing = a.firstText("days")?.let { "${it}d" },
                            badge = { MdBadge(a.firstText("dischargeType") ?: a.firstText("status") ?: "", if (open) MdTone.Warning else MdTone.Success) },
                            detail = {
                                Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                                    a.scalarPairs(limit = 20).forEach { (k, v) -> MdKeyValue(k, v) }
                                    if (open && canWrite) {
                                        Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                                            MdGhostButton("Move", { moving = a }, Modifier.weight(1f))
                                            MdGhostButton("Discharge", { closing = a }, Modifier.weight(1f))
                                        }
                                    }
                                }
                            },
                        )
                    }
                }
            }
        }
    }

    moving?.let { a ->
        MoveDialog(repo, a, onDismiss = { moving = null }) { msg, ok ->
            moving = null; note = msg; failed = !ok; list.reload()
        }
    }
    closing?.let { a ->
        DischargeDialog(repo, a, onDismiss = { closing = null }) { msg, ok ->
            closing = null; note = msg; failed = !ok; list.reload()
        }
    }
}

@Composable
private fun MoveDialog(
    repo: DynamicRepository,
    admission: JsonObject,
    onDismiss: () -> Unit,
    onDone: (String, Boolean) -> Unit,
) {
    val free = rememberRemote("free-beds") { repo.get("org/hospital/beds?status=free") }
    val scope = rememberCoroutineScope()
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Move ${admission.firstText("patient")}") },
        text = {
            Column {
                Text(
                    "Currently in ${admission.firstText("ward")} · ${admission.firstText("bed")}. Only free beds are listed.",
                    fontSize = CcType.sm,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Spacer(Modifier.height(CcSpace.s2))
                MdPageState(free.loading, free.error, onRetry = free.reload) {
                    val rows = free.data.findRows().filterIsInstance<JsonObject>()
                    if (rows.isEmpty()) {
                        MdEmptyState("No free bed anywhere", "Free one up first.")
                    } else {
                        LazyColumn(Modifier.heightIn(max = 300.dp)) {
                            items(rows) { b ->
                                MdRow(
                                    title = "${b.firstText("ward")} · ${b.firstText("label")}",
                                    subtitle = b.firstText("dailyRateBdt")?.let { "৳$it/day" },
                                    onClick = {
                                        scope.launch {
                                            repo.post(
                                                "org/hospital/admissions/${admission.firstText("id")}/transfer",
                                                buildJsonObject { put("toBedId", b.firstText("id") ?: "") },
                                            ).fold(
                                                { onDone("Patient moved.", true) },
                                                { onDone(it.message ?: "Could not move.", false) },
                                            )
                                        }
                                    },
                                )
                            }
                        }
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text("Close") } },
    )
}

@Composable
private fun DischargeDialog(
    repo: DynamicRepository,
    admission: JsonObject,
    onDismiss: () -> Unit,
    onDone: (String, Boolean) -> Unit,
) {
    var type by remember { mutableStateOf("recovered") }
    var summary by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Discharge ${admission.firstText("patient")}") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                Text("Outcome", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                MdChips(DISCHARGE_TYPES, type, { type = it }, labels = { humanizeKey(it) })
                MdField("Discharge summary", summary, { summary = it }, lines = 4)
                Text(
                    "${admission.firstText("ward")} · ${admission.firstText("bed")} goes to cleaning, not straight back to free.",
                    fontSize = CcType.xs,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        },
        confirmButton = {
            TextButton(
                enabled = !busy,
                onClick = {
                    busy = true
                    scope.launch {
                        repo.post(
                            "org/hospital/admissions/${admission.firstText("id")}/discharge",
                            buildJsonObject {
                                put("dischargeType", type)
                                if (summary.isNotBlank()) put("summary", summary.trim())
                            },
                        ).fold(
                            { onDone("Discharged.", true) },
                            { onDone(it.message ?: "Could not discharge.", false) },
                        )
                        busy = false
                    }
                },
            ) { Text(if (busy) "Discharging…" else "Discharge") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

/** Departments, wards, and bulk bed creation. */
@Composable
fun WardsScreen(repo: DynamicRepository) {
    val depts = rememberRemote("depts") { repo.get("org/hospital/departments") }
    val wards = rememberRemote("wards") { repo.get("org/hospital/wards") }
    var deptName by remember { mutableStateOf("") }
    var wardName by remember { mutableStateOf("") }
    var wardKind by remember { mutableStateOf("general") }
    var bedWard by remember { mutableStateOf<String?>(null) }
    var bedFrom by remember { mutableStateOf("1") }
    var bedTo by remember { mutableStateOf("10") }
    var bedRate by remember { mutableStateOf("0") }
    var busy by remember { mutableStateOf(false) }
    var note by remember { mutableStateOf<String?>(null) }
    var failed by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    val wardRows = wards.data.findRows().filterIsInstance<JsonObject>()

    MdScreen {
        note?.let { MdBanner(it, if (failed) MdTone.Danger else MdTone.Success, onDismiss = { note = null }) }

        MdCard {
            MdCardHeader("Departments", badge = { MdBadge("${depts.data.findRows().size}") })
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                MdField("New department", deptName, { deptName = it }, placeholder = "Medicine, Surgery…")
                MdPrimaryButton(
                    "Add department",
                    {
                        scope.launch {
                            repo.post("org/hospital/departments", buildJsonObject { put("name", deptName.trim()) }).fold(
                                { deptName = ""; note = "Department added."; failed = false },
                                { note = it.message; failed = true },
                            )
                            depts.reload()
                        }
                    },
                    Modifier.fillMaxWidth(),
                    enabled = deptName.trim().length > 1,
                )
                depts.data.findRows().filterIsInstance<JsonObject>().forEach { d ->
                    MdRow(
                        title = d.firstText("name") ?: "Department",
                        subtitle = d.firstText("head"),
                        trailing = d.firstText("wards")?.let { "$it wards" },
                    )
                }
            }
        }

        MdCard {
            MdCardHeader("Wards", badge = { MdBadge("${wardRows.size}") })
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                MdField("New ward", wardName, { wardName = it }, placeholder = "ICU, Cabin Block A…")
                Text("Type", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                MdChips(WARD_KINDS, wardKind, { wardKind = it }, labels = { it.uppercase() })
                MdPrimaryButton(
                    "Add ward",
                    {
                        scope.launch {
                            repo.post(
                                "org/hospital/wards",
                                buildJsonObject { put("name", wardName.trim()); put("kind", wardKind) },
                            ).fold(
                                { wardName = ""; note = "Ward added."; failed = false },
                                { note = it.message; failed = true },
                            )
                            wards.reload()
                        }
                    },
                    Modifier.fillMaxWidth(),
                    enabled = wardName.isNotBlank(),
                )
                wardRows.forEach { w ->
                    MdRow(
                        title = w.firstText("name") ?: "Ward",
                        subtitle = w.firstText("department"),
                        trailing = w.firstText("beds")?.let { "$it beds" },
                        badge = w.firstText("kind")?.let { k -> { MdBadge(k.uppercase(), if (k == "icu" || k == "ccu") MdTone.Danger else MdTone.Neutral) } },
                    )
                }
            }
        }

        MdCard {
            MdCardHeader("Add beds")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                if (wardRows.isEmpty()) {
                    Text("Add a ward first.", fontSize = CcType.base, color = MaterialTheme.colorScheme.onSurfaceVariant)
                } else {
                    Text("Ward", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    MdChips(
                        wardRows.mapNotNull { it.firstText("id") },
                        bedWard,
                        { bedWard = it },
                        labels = { id -> wardRows.firstOrNull { it.firstText("id") == id }?.firstText("name") ?: "Ward" },
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                        MdField("From", bedFrom, { bedFrom = it.filter(Char::isDigit) }, Modifier.weight(1f), numeric = true)
                        MdField("To", bedTo, { bedTo = it.filter(Char::isDigit) }, Modifier.weight(1f), numeric = true)
                        MdField("৳/day", bedRate, { bedRate = it.filter(Char::isDigit) }, Modifier.weight(1f), numeric = true)
                    }
                    MdPrimaryButton(
                        "Add beds",
                        {
                            val from = bedFrom.toIntOrNull()
                            val to = bedTo.toIntOrNull()
                            val ward = bedWard
                            when {
                                ward == null -> { note = "Pick a ward."; failed = true }
                                from == null || to == null || to < from -> { note = "Give a valid number range."; failed = true }
                                to - from > 199 -> { note = "Add at most 200 beds at a time."; failed = true }
                                else -> {
                                    busy = true
                                    scope.launch {
                                        // Duplicates are expected when topping a ward up, so
                                        // they are counted rather than treated as a failure.
                                        var made = 0
                                        var skipped = 0
                                        for (n in from..to) {
                                            repo.post(
                                                "org/hospital/beds",
                                                buildJsonObject {
                                                    put("wardId", ward)
                                                    put("label", n.toString())
                                                    put("dailyRateBdt", bedRate.toIntOrNull() ?: 0)
                                                },
                                            ).fold({ made++ }, { skipped++ })
                                        }
                                        note = if (skipped > 0) "$made beds added, $skipped already existed." else "$made beds added."
                                        failed = false
                                        busy = false
                                        wards.reload()
                                    }
                                }
                            }
                        },
                        Modifier.fillMaxWidth(),
                        loading = busy,
                    )
                }
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}
