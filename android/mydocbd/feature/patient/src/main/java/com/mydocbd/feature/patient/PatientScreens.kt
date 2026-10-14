package com.mydocbd.feature.patient

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Medication
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import com.mydocbd.data.DynamicRepository
import com.mydocbd.designsystem.CcSpace
import com.mydocbd.designsystem.CcType
import com.mydocbd.ui.*
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/**
 * The patient's own home: what to take now, what is coming, what needs attention.
 *
 * Written for someone who is unwell and on a cheap phone, so it leads with
 * today's doses and the next appointment rather than with navigation.
 */
@Composable
fun PatientHomeScreen(repo: DynamicRepository) {
    val meds = rememberRemote("meds") { repo.get("me/medicines") }
    val appts = rememberRemote("appts") { repo.get("me/appointments") }
    val alerts = rememberRemote("alerts") { repo.get("me/alerts") }

    MdScreen {
        val alertRows = alerts.data.findRows().filterIsInstance<JsonObject>()
        alertRows.take(3).forEach { a ->
            MdBanner(
                a.firstText("message", "title", "text") ?: "Something needs your attention.",
                toneFor(a.firstText("severity", "level")).takeIf { it != MdTone.Neutral } ?: MdTone.Warning,
            )
        }

        val doses = meds.data.findRows().filterIsInstance<JsonObject>()
        val due = doses.count { it.bool("taken") != true }
        MdCard {
            MdCardHeader("Today's medicines", badge = { MdBadge(if (due == 0) "All taken" else "$due due", if (due == 0) MdTone.Success else MdTone.Warning) })
            when {
                meds.loading -> MdPageState(true, null) {}
                meds.error != null -> MdEmptyState("Could not load medicines", meds.error)
                doses.isEmpty() -> MdEmptyState("No medicine scheduled", "Doses from your prescriptions appear here.")
                else -> doses.take(6).forEach { d ->
                    MdRow(
                        title = d.firstText("name") ?: "Medicine",
                        subtitle = listOfNotNull(d.firstText("strength"), d.firstText("when"), d.firstText("timeOfDay")).joinToString(" · ").ifBlank { null },
                        badge = if (d.bool("taken") == true) {
                            { MdBadge("Taken", MdTone.Success) }
                        } else null,
                    )
                }
            }
        }

        MdCard {
            MdCardHeader("Appointments")
            val rows = appts.data.findRows().filterIsInstance<JsonObject>()
            if (rows.isEmpty()) {
                MdEmptyState("Nothing booked", "Ask the chamber to book you in, or request a slot.")
            } else {
                rows.take(4).forEach { a ->
                    MdRow(
                        title = a.firstText("doctor.name", "doctorName", "doctor") ?: "Appointment",
                        subtitle = listOfNotNull(a.firstText("date", "scheduledAt", "startsAt"), a.firstText("time")).joinToString(" · ").ifBlank { null },
                        badge = a.firstText("status")?.let { s -> { MdBadge(humanizeKey(s), toneFor(s)) } },
                    )
                }
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}

/**
 * Today's doses, each with the one action the screen exists for.
 *
 * Marking a dose taken is the only write a patient makes daily, so it is a
 * single tap on the row and nothing else competes with it.
 */
@Composable
fun PatientMedicinesScreen(repo: DynamicRepository) {
    val remote = rememberRemote("meds") { repo.get("me/medicines") }
    val scope = rememberCoroutineScope()
    var note by remember { mutableStateOf<String?>(null) }

    Column(Modifier.fillMaxSize()) {
        note?.let { Box(Modifier.padding(CcSpace.s4)) { MdBanner(it, MdTone.Success, onDismiss = { note = null }) } }
        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows().filterIsInstance<JsonObject>()
            if (rows.isEmpty()) {
                MdEmptyState("No medicine scheduled", "Doses from your prescriptions appear here.", Icons.Filled.Medication)
            } else {
                LazyColumn {
                    items(rows) { d ->
                        val taken = d.bool("taken") == true
                        val id = d.firstText("id")
                        MdRow(
                            title = d.firstText("name") ?: "Medicine",
                            subtitle = listOfNotNull(d.firstText("generic"), d.firstText("strength")).joinToString(" · ").ifBlank { null },
                            meta = listOfNotNull(d.firstText("timeOfDay"), d.firstText("when")).joinToString(" · ").ifBlank { null },
                            badge = { MdBadge(if (taken) "Taken" else "Due", if (taken) MdTone.Success else MdTone.Warning) },
                            detail = {
                                Column {
                                    d.scalarPairs(limit = 12).forEach { (k, v) -> MdKeyValue(k, v) }
                                    if (!taken && id != null) {
                                        Spacer(Modifier.height(CcSpace.s2))
                                        MdPrimaryButton("I have taken this", onClick = {
                                            scope.launch {
                                                note = repo.post("me/medicines/$id/taken")
                                                    .fold({ "Marked as taken." }, { it.message })
                                                remote.reload()
                                            }
                                        })
                                    }
                                }
                            },
                        )
                    }
                }
            }
        }
    }
}

/**
 * Home readings.
 *
 * Blood pressure is a text field with the server's own `120/80` shape, and
 * everything else is numeric — the API rejects a malformed reading rather than
 * storing a number nobody can interpret, so the form does not pretend otherwise.
 */
@Composable
fun PatientVitalsScreen(repo: DynamicRepository) {
    val remote = rememberRemote("vitals") { repo.get("me/vitals") }
    var bp by remember { mutableStateOf("") }
    var pulse by remember { mutableStateOf("") }
    var weight by remember { mutableStateOf("") }
    var glucose by remember { mutableStateOf("") }
    var temp by remember { mutableStateOf("") }

    val add = rememberAction(onDone = remote.reload) {
        repo.post(
            "me/vitals",
            buildJsonObject {
                if (bp.isNotBlank()) put("bp", bp.trim())
                pulse.trim().toIntOrNull()?.let { put("pulse", it) }
                weight.trim().toDoubleOrNull()?.let { put("weight", it) }
                glucose.trim().toDoubleOrNull()?.let { put("glucose", it) }
                temp.trim().toDoubleOrNull()?.let { put("temp", it) }
            },
        ).map {
            bp = ""; pulse = ""; weight = ""; glucose = ""; temp = ""
            "Reading saved."
        }
    }

    val anything = listOf(bp, pulse, weight, glucose, temp).any { it.isNotBlank() }

    MdScreen {
        add.message?.let { MdBanner(it, if (add.failed) MdTone.Danger else MdTone.Success, onDismiss = add.clear) }
        MdCard {
            MdCardHeader("Add a reading")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                MdField("Blood pressure", bp, { bp = it }, placeholder = "120/80")
                Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                    MdField("Pulse", pulse, { pulse = it }, Modifier.weight(1f), numeric = true)
                    MdField("Weight (kg)", weight, { weight = it }, Modifier.weight(1f), numeric = true)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                    MdField("Glucose (mmol/L)", glucose, { glucose = it }, Modifier.weight(1f), numeric = true)
                    MdField("Temp (°C)", temp, { temp = it }, Modifier.weight(1f), numeric = true)
                }
                MdPrimaryButton("Save reading", add.run, Modifier.fillMaxWidth(), enabled = anything, loading = add.running)
            }
        }

        MdCard {
            MdCardHeader("History")
            MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
                val rows = remote.data.findRows().filterIsInstance<JsonObject>()
                if (rows.isEmpty()) {
                    MdEmptyState("No readings yet", "Anything you record here is visible to your doctor.")
                } else {
                    Column {
                        rows.take(40).forEach { v ->
                            MdRow(
                                title = v.firstText("recordedAt", "createdAt", "date") ?: "Reading",
                                subtitle = listOfNotNull(
                                    v.firstText("bp")?.let { "BP $it" },
                                    v.firstText("pulse")?.let { "Pulse $it" },
                                    v.firstText("weight")?.let { "$it kg" },
                                    v.firstText("glucose")?.let { "Glucose $it" },
                                    v.firstText("temp")?.let { "$it °C" },
                                ).joinToString(" · ").ifBlank { null },
                            )
                        }
                    }
                }
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}

/**
 * Appointments the patient can actually change.
 *
 * Cancelling is offered, rescheduling is not: the reschedule endpoint needs a
 * slot the phone cannot pick yet, and a half-working reschedule that fails at
 * the end is worse than one that says where to go.
 */
@Composable
fun PatientAppointmentsScreen(repo: DynamicRepository) {
    var inCall by remember { mutableStateOf<String?>(null) }

    val active = inCall
    if (active != null) {
        MdTeleconsult(active, repo::get, onBack = { inCall = null })
        return
    }

    val remote = rememberRemote("me-appts") { repo.get("me/appointments") }
    val scope = rememberCoroutineScope()
    var note by remember { mutableStateOf<String?>(null) }
    var failed by remember { mutableStateOf(false) }

    Column(Modifier.fillMaxSize()) {
        note?.let {
            Box(Modifier.padding(CcSpace.s4)) {
                MdBanner(it, if (failed) MdTone.Danger else MdTone.Success, onDismiss = { note = null })
            }
        }
        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows().filterIsInstance<JsonObject>()
            if (rows.isEmpty()) {
                MdEmptyState("Nothing booked", "Your chamber can book you in, or you can request a slot from the web app.")
            } else {
                LazyColumn {
                    items(rows) { a ->
                        val id = a.firstText("id")
                        val status = a.firstText("status")
                        val open = status?.lowercase() !in listOf("cancelled", "canceled", "completed", "no_show")
                        MdRow(
                            title = a.firstText("doctor.name", "doctorName") ?: "Appointment",
                            subtitle = listOfNotNull(a.firstText("date", "scheduledAt", "startsAt"), a.firstText("time")).joinToString(" · ").ifBlank { null },
                            meta = a.firstText("chamber.name", "chamberName", "type"),
                            badge = status?.let { s -> { MdBadge(humanizeKey(s), toneFor(s)) } },
                            detail = {
                                Column {
                                    a.scalarPairs(limit = 16).forEach { (k, v) -> MdKeyValue(k, v) }
                                    // A video slot can be joined from here; the room
                                    // is the same one the doctor opens.
                                    if (open && id != null && a.firstText("type") == "video") {
                                        Spacer(Modifier.height(CcSpace.s2))
                                        MdPrimaryButton(
                                            "Join the video call",
                                            { inCall = id },
                                            Modifier.fillMaxWidth(),
                                        )
                                    }
                                    if (open && id != null) {
                                        Spacer(Modifier.height(CcSpace.s2))
                                        MdConfirmButton(
                                            "Cancel this appointment",
                                            confirmTitle = "Cancel?",
                                            confirmBody = "The chamber is told, and the slot is released to someone else.",
                                            onConfirm = {
                                                scope.launch {
                                                    repo.post("me/appointments/$id/cancel").fold(
                                                        { note = "Appointment cancelled."; failed = false },
                                                        { note = it.message; failed = true },
                                                    )
                                                    remote.reload()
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
    }
}

/** Every prescription the patient has been issued, with its medicines. */
@Composable
fun PatientHistoryScreen(repo: DynamicRepository) {
    val remote = rememberRemote("history") { repo.get("me/prescriptions") }
    MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
        val rows = remote.data.findRows().filterIsInstance<JsonObject>()
        if (rows.isEmpty()) {
            MdEmptyState("No prescriptions yet", "Anything a doctor issues you appears here, and stays.")
        } else {
            LazyColumn {
                items(rows) { rx ->
                    val lines = rx.at("lines").list().filterIsInstance<JsonObject>()
                    MdRow(
                        title = rx.firstText("dx", "diagnosis") ?: "Prescription",
                        subtitle = rx.firstText("doctor.name", "doctorName"),
                        meta = rx.firstText("issuedAt", "createdAt"),
                        badge = rx.firstText("status")?.let { s -> { MdBadge(humanizeKey(s), toneFor(s)) } },
                        detail = {
                            Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s1)) {
                                if (lines.isEmpty()) {
                                    Text("No medicines on this prescription.", fontSize = CcType.sm, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                } else {
                                    lines.forEach { l ->
                                        Text(
                                            listOfNotNull(l.firstText("name"), l.firstText("dose"), l.firstText("timing"), l.firstText("duration"))
                                                .joinToString(" · "),
                                            fontSize = CcType.base,
                                            fontWeight = FontWeight.Medium,
                                            color = MaterialTheme.colorScheme.onSurface,
                                        )
                                    }
                                }
                                rx.at("advice").asText()?.let { MdKeyValue("Advice", it) }
                            }
                        },
                    )
                }
            }
        }
    }
}

/** Blood donor search — the public feature, reachable from inside the portal. */
@Composable
fun BloodSearchScreen(repo: DynamicRepository) {
    var group by remember { mutableStateOf("O+") }
    var district by remember { mutableStateOf("") }
    val groups = listOf("A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-")
    val remote = rememberRemote(group to district) {
        repo.get("blood/donors/search?blood=${group.replace("+", "%2B")}" + if (district.isNotBlank()) "&district=$district" else "")
    }

    Column(Modifier.fillMaxSize()) {
        Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
            MdChips(groups, group, { group = it })
            MdSearchField(district, { district = it }, "District or area")
        }
        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows().filterIsInstance<JsonObject>()
            if (rows.isEmpty()) {
                MdEmptyState("No donor listed", "Try a nearby district, or a compatible group.", Icons.Filled.CheckCircle)
            } else {
                LazyColumn {
                    items(rows) { d ->
                        MdRow(
                            title = d.firstText("name") ?: "Donor",
                            subtitle = listOfNotNull(d.firstText("district"), d.firstText("area")).joinToString(", ").ifBlank { null },
                            meta = d.firstText("lastDonatedAt")?.let { "Last donated $it" },
                            trailing = d.firstText("blood", "bloodGroup"),
                            badge = d.firstText("available", "eligible")?.let { s -> { MdBadge(if (s == "Yes") "Available" else "Unavailable", if (s == "Yes") MdTone.Success else MdTone.Neutral) } },
                        )
                    }
                }
            }
        }
    }
}
