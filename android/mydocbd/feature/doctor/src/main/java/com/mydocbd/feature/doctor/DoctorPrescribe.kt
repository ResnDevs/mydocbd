package com.mydocbd.feature.doctor

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.PersonSearch
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.mydocbd.data.DynamicRepository
import com.mydocbd.designsystem.CcSpace
import com.mydocbd.designsystem.CcType
import com.mydocbd.ui.*
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/** One drug on the pad, before it is sent. */
data class RxLine(
    val name: String,
    val generic: String? = null,
    val drugId: String? = null,
    val dose: String = "1 tablet",
    val timing: String = "1+0+1",
    val duration: String = "7 days",
)

private val DOSES = listOf("1 tablet", "2 tablets", "½ tablet", "1 capsule", "5 ml", "10 ml", "1 puff")
private val TIMINGS = listOf("1+0+1", "1+1+1", "0+0+1", "1+0+0", "0+1+0", "1+1+1+1", "SOS")
private val DURATIONS = listOf("3 days", "5 days", "7 days", "10 days", "14 days", "1 month", "Continue")

/**
 * The prescription pad.
 *
 * Built for a 48-second consultation, which is what the median Bangladeshi
 * outpatient visit actually gets: the doctor never types a dose, a timing or a
 * duration — each is one tap from a preset list, and the drug comes from the
 * catalogue so the generic and the spelling are the server's, not a typist's.
 * That is the whole answer to hand-written prescriptions; a form that takes
 * longer than a pad will not be used.
 */
@Composable
fun DoctorPrescribeScreen(repo: DynamicRepository) {
    var patient by remember { mutableStateOf<JsonObject?>(null) }
    var complaints by remember { mutableStateOf("") }
    var bp by remember { mutableStateOf("") }
    var pulse by remember { mutableStateOf("") }
    var tempF by remember { mutableStateOf("") }
    var spo2 by remember { mutableStateOf("") }
    var weightKg by remember { mutableStateOf("") }
    var examNotes by remember { mutableStateOf("") }
    var history by remember { mutableStateOf("") }
    var investigations by remember { mutableStateOf("") }
    var dx by remember { mutableStateOf("") }
    var advice by remember { mutableStateOf("") }
    var followUpDays by remember { mutableStateOf("") }
    var followUpNote by remember { mutableStateOf("") }
    var note by remember { mutableStateOf("") }
    val lines = remember { mutableStateListOf<RxLine>() }
    var rxId by remember { mutableStateOf<String?>(null) }
    var picking by remember { mutableStateOf(false) }

    val chosen = patient
    if (chosen == null) {
        PatientPicker(repo) { patient = it }
        return
    }

    val save = rememberAction {
        val ccList = complaints.lines().map { it.trim() }.filter { it.isNotEmpty() }
        val ixList = investigations.lines().map { it.trim() }.filter { it.isNotEmpty() }
        val exam = buildJsonObject {
            bp.trim().takeIf { it.isNotEmpty() }?.let { put("bp", it) }
            pulse.trim().toIntOrNull()?.let { put("pulse", it) }
            tempF.trim().toDoubleOrNull()?.let { put("tempF", it) }
            spo2.trim().toIntOrNull()?.let { put("spo2", it) }
            weightKg.trim().toDoubleOrNull()?.let { put("weightKg", it) }
            examNotes.trim().takeIf { it.isNotEmpty() }?.let { put("notes", it) }
        }
        repo.post(
            "prescriptions",
            buildJsonObject {
                put("patientId", chosen.firstText("id") ?: "")
                if (ccList.isNotEmpty()) put("chiefComplaints", buildJsonArray { ccList.forEach { add(it) } })
                if (exam.isNotEmpty()) put("examination", exam)
                if (history.isNotBlank()) put("history", history.trim())
                if (ixList.isNotEmpty()) put("investigations", buildJsonArray { ixList.forEach { add(it) } })
                if (dx.isNotBlank()) put("dx", dx.trim())
                if (note.isNotBlank()) put("clinicalNote", note.trim())
                followUpDays.trim().toIntOrNull()?.let { put("followUpDays", it) }
                if (followUpNote.isNotBlank()) put("followUpNote", followUpNote.trim())
                put("advice", buildJsonArray { advice.lines().map { it.trim() }.filter { it.isNotEmpty() }.forEach { add(it) } })
                put("lines", buildJsonArray {
                    lines.forEach { l ->
                        add(buildJsonObject {
                            put("name", l.name)
                            l.generic?.let { put("generic", it) }
                            l.drugId?.let { put("drugId", it) }
                            put("dose", l.dose)
                            put("timing", l.timing)
                            put("duration", l.duration)
                        })
                    }
                })
            },
        ).map { res ->
            rxId = res.firstText("id")
            "Saved as a draft. Nothing has reached the patient yet."
        }
    }

    val issue = rememberAction {
        val id = rxId ?: return@rememberAction Result.failure(IllegalStateException("Save the draft first."))
        repo.post("prescriptions/$id/issue").map { "Issued. The patient can now open it, and an SMS has gone out." }
    }

    MdScreen {
        save.message?.let { MdBanner(it, if (save.failed) MdTone.Danger else MdTone.Success, onDismiss = save.clear) }
        issue.message?.let { MdBanner(it, if (issue.failed) MdTone.Danger else MdTone.Success, onDismiss = issue.clear) }

        MdCard {
            MdCardHeader(
                chosen.firstText("name") ?: "Patient",
                badge = { MdBadge(chosen.firstText("blood") ?: "—") },
                action = { TextButton(onClick = { patient = null; rxId = null }) { Text("Change") } },
            )
            Column(Modifier.padding(CcSpace.s4)) {
                Text(
                    listOfNotNull(
                        chosen.firstText("age")?.let { "$it y" },
                        chosen.firstText("sex"),
                        chosen.firstText("phone"),
                    ).joinToString(" · "),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    fontSize = CcType.base,
                )
                // Allergies are the one field that must never be a tap away.
                chosen.at("allergies").asText()?.let {
                    Spacer(Modifier.height(CcSpace.s2))
                    MdBanner("Allergies: $it", MdTone.Danger)
                }
            }
        }

        MdCard {
            MdCardHeader("Medicines", badge = { MdBadge("${lines.size}") }, action = {
                TextButton(onClick = { picking = true }) { Text("Add") }
            })
            if (lines.isEmpty()) {
                MdEmptyState("No medicine yet", "Add from the catalogue so the generic name and spelling come from the server.")
            } else {
                lines.forEachIndexed { i, line ->
                    Column(Modifier.padding(horizontal = CcSpace.s4, vertical = CcSpace.s3)) {
                        Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(line.name, fontWeight = FontWeight.SemiBold, fontSize = CcType.base, color = MaterialTheme.colorScheme.onSurface)
                                line.generic?.let { Text(it, fontSize = CcType.sm, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                            }
                            IconButton(onClick = { lines.removeAt(i) }) {
                                Icon(Icons.Filled.Close, contentDescription = "Remove ${line.name}")
                            }
                        }
                        Spacer(Modifier.height(CcSpace.s2))
                        MdChips(DOSES, line.dose, { lines[i] = line.copy(dose = it) })
                        Spacer(Modifier.height(CcSpace.s1))
                        MdChips(TIMINGS, line.timing, { lines[i] = line.copy(timing = it) })
                        Spacer(Modifier.height(CcSpace.s1))
                        MdChips(DURATIONS, line.duration, { lines[i] = line.copy(duration = it) })
                    }
                    HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                }
            }
        }

        MdCard {
            MdCardHeader("C/C, O/E & Investigations")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                MdVoiceField("Chief complaints (C/C) — one per line", complaints, { complaints = it }, lines = 2, placeholder = "Fever for 3 days\nCough")
                Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                    MdField("BP (e.g. 120/80)", bp, { bp = it }, Modifier.weight(1f))
                    MdField("Pulse (/min)", pulse, { pulse = it }, Modifier.weight(1f), numeric = true)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                    MdField("Temp (°F)", tempF, { tempF = it }, Modifier.weight(1f), numeric = true)
                    MdField("SpO2 (%)", spo2, { spo2 = it }, Modifier.weight(1f), numeric = true)
                    MdField("Weight (kg)", weightKg, { weightKg = it }, Modifier.weight(1f), numeric = true)
                }
                MdVoiceField("Examination notes (O/E)", examNotes, { examNotes = it }, lines = 2, placeholder = "Chest clear, no organomegaly")
                MdVoiceField("History", history, { history = it }, lines = 2, placeholder = "HTN for 5 years, NKDA")
                MdVoiceField("Investigations (Ix) — one per line", investigations, { investigations = it }, lines = 2, placeholder = "CBC\nFBS")
            }
        }

        MdCard {
            MdCardHeader("Diagnosis, Advice & Follow-up")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                // Dictation, because this is the part of the pad that is typed
                // prose and the consultation it interrupts is ~48 seconds long.
                MdVoiceField("Diagnosis", dx, { dx = it }, placeholder = "e.g. Acute pharyngitis")
                MdVoiceField("Advice — one per line", advice, { advice = it }, lines = 3, placeholder = "Plenty of fluids\nRest for two days")
                Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                    MdField("Follow-up (days)", followUpDays, { followUpDays = it }, Modifier.weight(1f), numeric = true, placeholder = "7")
                    MdField("Follow-up note", followUpNote, { followUpNote = it }, Modifier.weight(2f), placeholder = "With CBC report")
                }
                MdVoiceField("Clinical note (private)", note, { note = it }, lines = 3)
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
            MdPrimaryButton(
                if (rxId == null) "Save draft" else "Save changes",
                save.run,
                Modifier.weight(1f),
                enabled = lines.isNotEmpty(),
                loading = save.running,
            )
            MdConfirmButton(
                "Issue",
                confirmTitle = "Issue this prescription?",
                confirmBody = "It becomes visible to the patient, an SMS goes out, and it can only be voided afterwards — not edited.",
                onConfirm = issue.run,
                modifier = Modifier.weight(1f),
                enabled = rxId != null,
                loading = issue.running,
            )
        }
        Text(
            "Save first, then issue. A draft is private to you.",
            fontSize = CcType.xs,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Spacer(Modifier.height(CcSpace.s8))
    }

    if (picking) {
        DrugPicker(repo, onDismiss = { picking = false }) { drug ->
            lines.add(
                RxLine(
                    name = drug.firstText("name") ?: "Medicine",
                    generic = drug.firstText("generic"),
                    drugId = drug.firstText("id"),
                ),
            )
            picking = false
        }
    }
}

/** Search-and-pick a patient. Shared by the pad and the solo console. */
@Composable
fun PatientPicker(repo: DynamicRepository, onPick: (JsonObject) -> Unit) {
    var q by remember { mutableStateOf("") }
    val remote = rememberRemote(q) {
        if (q.length > 2) repo.get("patients/search?q=$q") else repo.get("patients?limit=30")
    }
    Column(Modifier.fillMaxSize()) {
        Box(Modifier.padding(CcSpace.s4)) {
            MdSearchField(q, { q = it }, "Search patient by name or mobile")
        }
        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows().filterIsInstance<JsonObject>()
            if (rows.isEmpty()) {
                MdEmptyState("No patient found", "Register the patient at the desk, or in the Solo Console.", Icons.Filled.PersonSearch)
            } else {
                Column {
                    rows.take(40).forEach { p ->
                        MdRow(
                            title = p.firstText("name") ?: "Patient",
                            subtitle = listOfNotNull(p.firstText("age")?.let { "$it y" }, p.firstText("sex"), p.firstText("phone")).joinToString(" · "),
                            meta = p.at("conditions").asText(),
                            onClick = { onPick(p) },
                        )
                    }
                }
            }
        }
    }
}

/** Catalogue search in a sheet, so the pad keeps its state behind it. */
@Composable
private fun DrugPicker(repo: DynamicRepository, onDismiss: () -> Unit, onPick: (JsonObject) -> Unit) {
    var q by remember { mutableStateOf("") }
    val remote = rememberRemote(q) { repo.get("drugs?limit=40" + if (q.length > 1) "&q=$q" else "") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Add a medicine") },
        text = {
            Column {
                MdSearchField(q, { q = it }, "Brand, generic or manufacturer")
                Spacer(Modifier.height(CcSpace.s3))
                MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
                    val rows = remote.data.findRows().filterIsInstance<JsonObject>()
                    if (rows.isEmpty()) {
                        MdEmptyState("Nothing matched", "Type at least two letters of the brand or generic.")
                    } else {
                        LazyColumn(Modifier.heightIn(max = 380.dp)) {
                            items(rows) { d ->
                                MdRow(
                                    title = d.firstText("name") ?: "Medicine",
                                    subtitle = d.firstText("generic"),
                                    meta = listOfNotNull(d.firstText("strength"), d.firstText("manufacturer")).joinToString(" · ").ifBlank { null },
                                    trailing = d.firstText("priceBdt", "price")?.let { "৳$it" },
                                    onClick = { onPick(d) },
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
