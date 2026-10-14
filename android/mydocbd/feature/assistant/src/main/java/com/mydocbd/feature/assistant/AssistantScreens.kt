package com.mydocbd.feature.assistant

import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.UploadFile
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.mydocbd.data.DynamicRepository
import com.mydocbd.designsystem.CcSpace
import com.mydocbd.designsystem.CcType
import com.mydocbd.ui.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.io.File

private val REPORT_TYPES = listOf("report", "x-ray", "ultrasound", "ct", "mri", "ecg", "discharge", "other")

/**
 * Report upload — the reason the assistant portal exists.
 *
 * The product problem it solves is specific: doctors will not type a patient's
 * old reports in, and assistants who are asked to do it unpaid stop doing it.
 * So this is deliberately the shortest path in the whole app — pick the patient,
 * pick the file, one tap — and the upload is logged to the patient's history so
 * the work is attributable and can be counted for payment.
 */
@Composable
fun DeskUploadScreen(repo: DynamicRepository) {
    var patient by remember { mutableStateOf<JsonObject?>(null) }
    var type by remember { mutableStateOf("report") }
    var labSource by remember { mutableStateOf("") }
    var picked by remember { mutableStateOf<Uri?>(null) }
    var pickedName by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var note by remember { mutableStateOf<String?>(null) }
    var failed by remember { mutableStateOf(false) }
    // Set by a successful upload so the reader can be offered on the same screen.
    var lastReportId by remember { mutableStateOf<String?>(null) }
    var reading by remember { mutableStateOf(false) }

    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    val chooser = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        picked = uri
        pickedName = uri?.let { u ->
            context.contentResolver.query(u, null, null, null, null)?.use { c ->
                val i = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (i >= 0 && c.moveToFirst()) c.getString(i) else null
            }
        }
    }

    val readingId = lastReportId
    if (reading && readingId != null) {
        ReportExtractionScreen(repo, readingId, onBack = { reading = false })
        return
    }

    val chosen = patient
    if (chosen == null) {
        Column(Modifier.fillMaxSize()) {
            Box(Modifier.padding(CcSpace.s4)) {
                MdBanner("Pick the patient whose report you are uploading.", MdTone.Info)
            }
            lastReportId?.let {
                Box(Modifier.padding(horizontal = CcSpace.s4)) {
                    MdGhostButton("Read the last upload into values", { reading = true }, Modifier.fillMaxWidth())
                }
            }
            DeskPatientPicker(repo) { patient = it }
        }
        return
    }

    fun upload() {
        val uri = picked ?: return
        val pid = chosen.firstText("id") ?: return
        busy = true
        note = null
        scope.launch {
            val result = withContext(Dispatchers.IO) {
                runCatching {
                    val mime = context.contentResolver.getType(uri) ?: "application/octet-stream"
                    val name = pickedName ?: "report"
                    val temp = File(context.cacheDir, name)
                    context.contentResolver.openInputStream(uri)!!.use { input ->
                        temp.outputStream().use { output -> input.copyTo(output) }
                    }
                    Triple(temp, mime, name)
                }
            }
            result.fold(
                onSuccess = { (temp, mime, _) ->
                    repo.upload("patients/$pid/reports", temp, mime, type, labSource.trim().ifBlank { null }).fold(
                        { res ->
                            note = "Uploaded. It is on the patient's history and attributed to you."
                            failed = false
                            picked = null
                            pickedName = null
                            lastReportId = res.firstText("id")
                        },
                        { note = it.message; failed = true },
                    )
                    withContext(Dispatchers.IO) { temp.delete() }
                },
                onFailure = { note = "Could not read that file."; failed = true },
            )
            busy = false
        }
    }

    MdScreen {
        note?.let { MdBanner(it, if (failed) MdTone.Danger else MdTone.Success, onDismiss = { note = null }) }

        MdCard {
            MdCardHeader(
                chosen.firstText("name") ?: "Patient",
                badge = { MdBadge(chosen.firstText("id") ?: "—") },
                action = { TextButton(onClick = { patient = null }) { Text("Change") } },
            )
            Column(Modifier.padding(CcSpace.s4)) {
                Text(
                    listOfNotNull(chosen.firstText("age")?.let { "$it y" }, chosen.firstText("sex"), chosen.firstText("phone")).joinToString(" · "),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    fontSize = CcType.base,
                )
            }
        }

        lastReportId?.let { rid ->
            MdCard {
                MdCardHeader("Read it into values", badge = { MdBadge("Optional", MdTone.Info) })
                Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                    Text(
                        "A printed lab report can be read into structured values, which is what makes " +
                            "the upload searchable later instead of just an image. You confirm every row.",
                        fontSize = CcType.base,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    MdPrimaryButton("Read the values", { reading = true }, Modifier.fillMaxWidth())
                }
            }
        }

        MdCard {
            MdCardHeader("The file")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                MdGhostButton(
                    pickedName ?: "Choose a photo or PDF",
                    onClick = { chooser.launch("*/*") },
                    Modifier.fillMaxWidth(),
                )
                Text("What is it?", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                MdChips(REPORT_TYPES, type, { type = it }, labels = { humanizeKey(it) })
                MdField("Which lab? (optional)", labSource, { labSource = it }, placeholder = "Popular Diagnostics, Dhanmondi")
                MdPrimaryButton(
                    "Upload",
                    ::upload,
                    Modifier.fillMaxWidth(),
                    enabled = picked != null,
                    loading = busy,
                )
                Text(
                    "Up to 10 MB per file — the server's limit. A clear phone photo of a printed report is enough.",
                    fontSize = CcType.xs,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}

/** Patient search for the desk. Same endpoint the doctor's picker uses. */
@Composable
fun DeskPatientPicker(repo: DynamicRepository, onPick: (JsonObject) -> Unit) {
    var q by remember { mutableStateOf("") }
    val remote = rememberRemote(q) {
        if (q.length > 2) repo.get("patients/search?q=$q") else repo.get("patients?limit=30")
    }
    Column(Modifier.fillMaxSize()) {
        Box(Modifier.padding(horizontal = CcSpace.s4, vertical = CcSpace.s2)) {
            MdSearchField(q, { q = it }, "Search patient by name or mobile")
        }
        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows().filterIsInstance<JsonObject>()
            if (rows.isEmpty()) {
                MdEmptyState("No patient found", "Register them first under Register Patient.")
            } else {
                Column {
                    rows.take(40).forEach { p ->
                        MdRow(
                            title = p.firstText("name") ?: "Patient",
                            subtitle = listOfNotNull(p.firstText("age")?.let { "$it y" }, p.firstText("sex"), p.firstText("phone")).joinToString(" · "),
                            onClick = { onPick(p) },
                        )
                    }
                }
            }
        }
    }
}

/**
 * The desk's queue: check patients in, and see where the queue stands.
 *
 * The desk can add to the queue but cannot call the next patient — that is the
 * doctor's action, and the server enforces it, so the button is not shown here
 * rather than shown and refused.
 */
@Composable
fun DeskQueueScreen(repo: DynamicRepository) {
    val chambers = rememberRemote("chambers") { repo.get("chambers") }
    var chamberId by remember { mutableStateOf<String?>(null) }
    var patient by remember { mutableStateOf<JsonObject?>(null) }
    var dxNote by remember { mutableStateOf("") }

    MdPageState(chambers.loading, chambers.error, onRetry = chambers.reload) {
        val rows = chambers.data.findRows().filterIsInstance<JsonObject>()
        if (rows.isEmpty()) {
            MdEmptyState("No chamber yet", "An admin adds chambers before a queue can run.", Icons.Filled.Groups)
            return@MdPageState
        }
        val selected = chamberId ?: rows.first().firstText("id") ?: return@MdPageState
        val queue = rememberRemote(selected) { repo.get("queue/state?chamberId=$selected") }
        val chosen = patient

        val checkIn = rememberAction(onDone = { patient = null; dxNote = ""; queue.reload() }) {
            repo.post(
                "queue/check-in",
                buildJsonObject {
                    put("chamberId", selected)
                    put("patientId", chosen?.firstText("id") ?: "")
                    if (dxNote.isNotBlank()) put("initialDiagnosis", dxNote.trim())
                },
            ).map { res -> "Checked in as token ${res.firstText("token") ?: "—"}." }
        }

        MdScreen {
            checkIn.message?.let { MdBanner(it, if (checkIn.failed) MdTone.Danger else MdTone.Success, onDismiss = checkIn.clear) }

            if (rows.size > 1) MdChips(
                rows.mapNotNull { it.firstText("id") },
                selected,
                { chamberId = it },
                labels = { id -> rows.firstOrNull { it.firstText("id") == id }?.firstText("name") ?: "Chamber" },
            )

            MdCard {
                MdCardHeader("Check a patient in")
                Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                    if (chosen == null) {
                        Text(
                            "Choose a patient below to give them a token.",
                            fontSize = CcType.base,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    } else {
                        Text(
                            chosen.firstText("name") ?: "Patient",
                            fontWeight = FontWeight.SemiBold,
                            fontSize = CcType.base,
                            color = MaterialTheme.colorScheme.onSurface,
                        )
                        MdVoiceField("Why are they here? (optional)", dxNote, { dxNote = it }, placeholder = "Fever 3 days")
                        Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                            MdPrimaryButton("Check in", checkIn.run, Modifier.weight(1f), loading = checkIn.running)
                            MdGhostButton("Cancel", { patient = null }, Modifier.weight(1f))
                        }
                    }
                }
            }

            MdPageState(queue.loading, queue.error, onRetry = queue.reload) {
                val current = queue.data.at("current").jobj()
                val waiting = queue.data.at("waiting").list().filterIsInstance<JsonObject>()
                MdCard {
                    MdCardHeader("Queue", badge = { MdBadge("${waiting.size} waiting", MdTone.Warning) })
                    current?.let {
                        MdRow(
                            title = it.firstText("name") ?: "Patient",
                            subtitle = it.firstText("meta"),
                            lead = it.firstText("token"),
                            badge = { MdBadge("In the room", MdTone.Info) },
                        )
                    }
                    if (waiting.isEmpty() && current == null) {
                        MdEmptyState("Queue is empty")
                    } else {
                        waiting.forEach { e ->
                            MdRow(
                                title = e.firstText("name") ?: "Patient",
                                subtitle = e.firstText("meta"),
                                meta = e.firstText("initialDiagnosis"),
                                lead = e.firstText("token"),
                            )
                        }
                    }
                }
            }

            if (chosen == null) {
                MdCard {
                    MdCardHeader("Patients")
                    Box(Modifier.heightIn(max = 420.dp)) { DeskPatientPicker(repo) { patient = it } }
                }
            }
            Spacer(Modifier.height(CcSpace.s8))
        }
    }
}

private val SEXES = listOf("M", "F", "Other")
private val BLOODS = listOf("A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-", "Unknown")

@Composable
fun RegisterPatient(repo: DynamicRepository, onCreated: (JsonObject) -> Unit) {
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
            val id = res.firstText("id")
            name = ""; age = ""; phone = ""
            "Registered. Patient ID ${id ?: "issued"}."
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
                    "The 11-digit mobile is what the prescription SMS and the patient's own login are keyed to.",
                    fontSize = CcType.xs,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}
