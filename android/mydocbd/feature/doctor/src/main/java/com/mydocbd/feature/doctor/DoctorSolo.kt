package com.mydocbd.feature.doctor

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import com.mydocbd.data.DynamicRepository
import com.mydocbd.designsystem.CcSpace
import com.mydocbd.designsystem.CcType
import com.mydocbd.ui.*
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

private val SEXES = listOf("M", "F", "Other")
private val BLOODS = listOf("A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-", "Unknown")

/**
 * The solo console: register, check in, prescribe — for a doctor with no desk.
 *
 * Roughly half the chambers this app is built for have no assistant at all, so
 * the three jobs a receptionist would do are collapsed into one screen the
 * doctor can work through between patients without leaving it.
 */
@Composable
fun DoctorSoloScreen(repo: DynamicRepository) {
    var patient by remember { mutableStateOf<JsonObject?>(null) }
    var registering by remember { mutableStateOf(false) }

    val chambers = rememberRemote("chambers") { repo.get("chambers") }
    val chamberId = chambers.data.findRows().filterIsInstance<JsonObject>().firstOrNull()?.firstText("id")

    val chosen = patient
    if (chosen == null) {
        Column(Modifier.fillMaxSize()) {
            if (registering) {
                RegisterPatientForm(repo) { created -> patient = created; registering = false }
            } else {
                Box(Modifier.padding(horizontal = CcSpace.s4, vertical = CcSpace.s3)) {
                    MdPrimaryButton("Register a new patient", { registering = true }, Modifier.fillMaxWidth())
                }
                PatientPicker(repo) { patient = it }
            }
        }
        return
    }

    var dxNote by remember { mutableStateOf("") }
    var checkedIn by remember { mutableStateOf(false) }

    val checkIn = rememberAction(onDone = { checkedIn = true }) {
        val cid = chamberId ?: return@rememberAction Result.failure(
            IllegalStateException("Add a chamber first — a queue needs one."),
        )
        repo.post(
            "queue/check-in",
            buildJsonObject {
                put("chamberId", cid)
                put("patientId", chosen.firstText("id") ?: "")
                if (dxNote.isNotBlank()) put("initialDiagnosis", dxNote.trim())
            },
        ).map { res -> "Checked in as token ${res.firstText("token") ?: "—"}." }
    }

    MdScreen {
        checkIn.message?.let { MdBanner(it, if (checkIn.failed) MdTone.Danger else MdTone.Success, onDismiss = checkIn.clear) }

        MdCard {
            MdCardHeader(
                chosen.firstText("name") ?: "Patient",
                badge = { MdBadge(chosen.firstText("id") ?: "—") },
                action = { TextButton(onClick = { patient = null; checkedIn = false }) { Text("Change") } },
            )
            Column(Modifier.padding(CcSpace.s4)) {
                Text(
                    listOfNotNull(chosen.firstText("age")?.let { "$it y" }, chosen.firstText("sex"), chosen.firstText("blood"), chosen.firstText("phone"))
                        .joinToString(" · "),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    fontSize = CcType.base,
                )
            }
        }

        MdCard {
            MdCardHeader("Step 1 — check in", badge = { MdBadge(if (checkedIn) "Done" else "Pending", if (checkedIn) MdTone.Success else MdTone.Warning) })
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                MdVoiceField("Why are they here? (optional)", dxNote, { dxNote = it }, placeholder = "Fever 3 days")
                MdPrimaryButton(
                    if (checkedIn) "Check in again" else "Check in and issue a token",
                    checkIn.run,
                    Modifier.fillMaxWidth(),
                    loading = checkIn.running,
                )
            }
        }

        MdCard {
            MdCardHeader("Step 2 — prescribe")
            Column(Modifier.padding(CcSpace.s4)) {
                Text(
                    "Open the Prescription pad from the menu and this patient will be one tap away in the picker.",
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    fontSize = CcType.base,
                )
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}

/** Patient registration — the same fields the desk uses, and the only form both share. */
@Composable
fun RegisterPatientForm(repo: DynamicRepository, onCreated: (JsonObject) -> Unit) {
    var name by remember { mutableStateOf("") }
    var age by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var sex by remember { mutableStateOf("M") }
    var blood by remember { mutableStateOf("Unknown") }

    val create = rememberAction {
        repo.post(
            "patients",
            buildJsonObject {
                put("name", name.trim())
                put("age", age.trim().toIntOrNull() ?: 0)
                put("sex", sex)
                put("blood", blood)
                put("phone", phone.trim())
            },
        ).map { res ->
            res.jobj()?.let(onCreated)
            "Registered ${name.trim()}."
        }
    }

    MdScreen {
        create.message?.let { MdBanner(it, if (create.failed) MdTone.Danger else MdTone.Success, onDismiss = create.clear) }
        MdCard {
            MdCardHeader("New patient")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                MdField("Full name", name, { name = it })
                Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                    MdField("Age", age, { age = it.filter(Char::isDigit).take(3) }, Modifier.weight(1f), numeric = true)
                    MdField("Mobile", phone, { phone = it }, Modifier.weight(1f), numeric = true, placeholder = "01…")
                }
                Text("Sex", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                MdChips(SEXES, sex, { sex = it })
                Text("Blood group", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                MdChips(BLOODS, blood, { blood = it })
                MdPrimaryButton(
                    "Register",
                    create.run,
                    Modifier.fillMaxWidth(),
                    enabled = name.isNotBlank() && phone.length >= 11,
                    loading = create.running,
                )
                Text(
                    "An 11-digit mobile is what the SMS and the patient's own login are keyed to, so it is required.",
                    fontSize = CcType.xs,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}
