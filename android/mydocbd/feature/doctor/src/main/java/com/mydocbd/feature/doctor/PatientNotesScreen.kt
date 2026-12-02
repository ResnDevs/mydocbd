package com.mydocbd.feature.doctor

import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Description
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import com.mydocbd.data.DynamicRepository
import com.mydocbd.designsystem.CcSpace
import com.mydocbd.designsystem.CcType
import com.mydocbd.model.Patient
import com.mydocbd.ui.*
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

private val NOTE_KINDS = listOf("progress", "consult", "procedure", "discharge", "other")

private fun noteKindLabel(kind: String): String = when (kind) {
    "progress" -> "Progress"
    "consult" -> "Consult"
    "procedure" -> "Procedure"
    "discharge" -> "Discharge"
    else -> "Other"
}

/**
 * Per-patient clinical notes: draft -> signed -> amended.
 *
 * Mirrors `backend/apps/api/src/routes/clinical-notes.ts`:
 *  - drafts are visible only to their author and can be edited, discarded or signed;
 *  - signed notes are immutable; corrections create a new signed amendment naming
 *    the original and the reason, marking the original amended.
 */
@Composable
fun PatientNotesScreen(
    patient: Patient,
    repo: DynamicRepository,
    onBack: () -> Unit,
) {
    val notesRemote = rememberRemote(patient.id) { repo.get("patients/${patient.id}/notes") }
    var banner by remember(patient.id) { mutableStateOf<Pair<String, MdTone>?>(null) }

    var showNewDialog by remember { mutableStateOf(false) }
    var editingNote by remember { mutableStateOf<JsonObject?>(null) }
    var amendingNote by remember { mutableStateOf<JsonObject?>(null) }

    Column(Modifier.fillMaxSize()) {
        Row(
            Modifier.fillMaxWidth().padding(horizontal = CcSpace.s2, vertical = CcSpace.s2),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(CcSpace.s2),
        ) {
            IconButton(onClick = onBack) {
                Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back to patients")
            }
            Column(Modifier.weight(1f)) {
                Text(patient.name, fontWeight = FontWeight.Bold, fontSize = CcType.lg)
                Text(
                    "${patient.id} · ${patient.age}${patient.sex} · ${patient.blood}",
                    fontSize = CcType.sm,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            FilledTonalButton(onClick = { showNewDialog = true }) {
                Icon(Icons.Filled.Add, contentDescription = null)
                Spacer(Modifier.width(CcSpace.s1))
                Text("New note")
            }
        }
        HorizontalDivider(color = MaterialTheme.colorScheme.outline)

        MdPageState(notesRemote.loading, notesRemote.error, onRetry = notesRemote.reload) {
            val notes = notesRemote.data.findRows("notes").filterIsInstance<JsonObject>()
            MdScreen {
                banner?.let { (msg, tone) ->
                    MdBanner(msg, tone, onDismiss = { banner = null })
                }

                if (patient.conditions.isNotEmpty() || patient.allergies.isNotEmpty()) {
                    MdCard {
                        MdCardHeader("Summary")
                        Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s1)) {
                            if (patient.conditions.isNotEmpty()) {
                                MdKeyValue("Conditions", patient.conditions.joinToString(", "))
                            }
                            if (patient.allergies.isNotEmpty()) {
                                MdKeyValue("Allergies", patient.allergies.joinToString(", "))
                            }
                        }
                    }
                }

                if (notes.isEmpty()) {
                    MdEmptyState(
                        "No clinical notes yet",
                        "Start a draft note above. Only you see a draft until you sign it.",
                        Icons.Filled.Description,
                    )
                } else {
                    notes.forEach { note ->
                        ClinicalNoteCard(
                            note = note,
                            repo = repo,
                            onEdit = { editingNote = note },
                            onAmend = { amendingNote = note },
                            onChanged = { msg ->
                                banner = msg to MdTone.Success
                                notesRemote.reload()
                            },
                            onError = { msg ->
                                banner = msg to MdTone.Danger
                            },
                        )
                    }
                }
                Spacer(Modifier.height(CcSpace.s8))
            }
        }
    }

    if (showNewDialog) {
        DraftNoteDialog(
            title = "New clinical note",
            initialKind = "progress",
            initialBody = "",
            submitLabel = "Save draft",
            onDismiss = { showNewDialog = false },
            onSubmit = { kind, body ->
                repo.post(
                    "patients/${patient.id}/notes",
                    buildJsonObject {
                        put("kind", kind)
                        put("body", body)
                    },
                )
            },
            onDone = {
                showNewDialog = false
                banner = "Draft note saved." to MdTone.Success
                notesRemote.reload()
            },
        )
    }

    editingNote?.let { note ->
        val noteId = note.firstText("id")
        if (noteId != null) {
            DraftNoteDialog(
                title = "Edit draft note",
                initialKind = note.firstText("kind") ?: "progress",
                initialBody = note.firstText("body").orEmpty(),
                submitLabel = "Update draft",
                onDismiss = { editingNote = null },
                onSubmit = { kind, body ->
                    repo.patch(
                        "notes/$noteId",
                        buildJsonObject {
                            put("kind", kind)
                            put("body", body)
                        },
                    )
                },
                onDone = {
                    editingNote = null
                    banner = "Draft updated." to MdTone.Success
                    notesRemote.reload()
                },
            )
        }
    }

    amendingNote?.let { note ->
        val noteId = note.firstText("id")
        if (noteId != null) {
            AmendNoteDialog(
                initialBody = note.firstText("body").orEmpty(),
                onDismiss = { amendingNote = null },
                onSubmit = { body, reason ->
                    repo.post(
                        "notes/$noteId/amend",
                        buildJsonObject {
                            put("body", body)
                            put("reason", reason)
                        },
                    )
                },
                onDone = {
                    amendingNote = null
                    banner = "Signed amendment recorded." to MdTone.Success
                    notesRemote.reload()
                },
            )
        }
    }
}

@Composable
private fun ClinicalNoteCard(
    note: JsonObject,
    repo: DynamicRepository,
    onEdit: () -> Unit,
    onAmend: () -> Unit,
    onChanged: (String) -> Unit,
    onError: (String) -> Unit,
) {
    val noteId = note.firstText("id").orEmpty()
    val kind = note.firstText("kind") ?: "progress"
    val status = note.firstText("status") ?: "draft"
    val body = note.firstText("body").orEmpty()
    val author = note.firstText("authorName") ?: "Clinician"
    val timestamp = note.firstText("signedAt", "updatedAt", "createdAt").orEmpty()
    val amendReason = note.firstText("amendReason")

    val scope = rememberCoroutineScope()
    var busy by remember(noteId) { mutableStateOf(false) }

    MdCard {
        MdCardHeader(
            title = noteKindLabel(kind),
            badge = { MdBadge(status, toneFor(status)) },
        )
        Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
            Text(
                listOf(author, timestamp).filter { it.isNotBlank() }.joinToString(" · "),
                fontSize = CcType.xs,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            amendReason?.let {
                MdBanner("Amendment reason: $it", MdTone.Info)
            }
            Text(body, fontSize = CcType.base, color = MaterialTheme.colorScheme.onSurface)

            when (status.lowercase()) {
                "draft" -> {
                    Row(
                        Modifier.fillMaxWidth().padding(top = CcSpace.s2),
                        horizontalArrangement = Arrangement.spacedBy(CcSpace.s2),
                    ) {
                        MdGhostButton("Edit", onEdit, Modifier.weight(1f), enabled = !busy)
                        MdConfirmButton(
                            text = "Sign",
                            confirmTitle = "Sign clinical note?",
                            confirmBody = "Once signed, this note becomes part of the permanent record and cannot be edited — only amended.",
                            onConfirm = {
                                scope.launch {
                                    busy = true
                                    repo.post("notes/$noteId/sign").fold(
                                        onSuccess = { onChanged("Note signed.") },
                                        onFailure = { onError(it.message ?: "Could not sign note.") },
                                    )
                                    busy = false
                                }
                            },
                            modifier = Modifier.weight(1f),
                            enabled = !busy,
                            loading = busy,
                        )
                    }
                    MdConfirmButton(
                        text = "Discard draft",
                        confirmTitle = "Discard this draft?",
                        confirmBody = "The draft will be permanently deleted.",
                        onConfirm = {
                            scope.launch {
                                busy = true
                                repo.delete("notes/$noteId").fold(
                                    onSuccess = { onChanged("Draft discarded.") },
                                    onFailure = { onError(it.message ?: "Could not discard draft.") },
                                )
                                busy = false
                            }
                        },
                        modifier = Modifier.fillMaxWidth(),
                        enabled = !busy,
                    )
                }
                "signed" -> {
                    Row(
                        Modifier.fillMaxWidth().padding(top = CcSpace.s2),
                        horizontalArrangement = Arrangement.End,
                    ) {
                        MdGhostButton("Amend note", onAmend, enabled = !busy)
                    }
                }
            }
        }
    }
}

@Composable
private fun DraftNoteDialog(
    title: String,
    initialKind: String,
    initialBody: String,
    submitLabel: String,
    onDismiss: () -> Unit,
    onSubmit: suspend (String, String) -> Result<*>,
    onDone: () -> Unit,
) {
    var kind by remember(initialKind) { mutableStateOf(initialKind) }
    var body by remember(initialBody) { mutableStateOf(initialBody) }
    var error by remember { mutableStateOf<String?>(null) }
    var saving by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    AlertDialog(
        onDismissRequest = { if (!saving) onDismiss() },
        title = { Text(title) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                error?.let { MdBanner(it, MdTone.Danger, onDismiss = { error = null }) }
                Text("Note type", fontSize = CcType.sm, fontWeight = FontWeight.Medium)
                MdChips(NOTE_KINDS, kind, { if (!saving) kind = it }, labels = ::noteKindLabel)
                MdField(
                    label = "Clinical note",
                    value = body,
                    onValueChange = { body = it },
                    placeholder = "Findings, assessment, plan",
                    lines = 5,
                    enabled = !saving,
                )
            }
        },
        confirmButton = {
            Button(
                enabled = !saving,
                onClick = {
                    val trimmed = body.trim()
                    if (trimmed.isEmpty()) {
                        error = "Write the note before saving."
                        return@Button
                    }
                    scope.launch {
                        saving = true
                        error = null
                        onSubmit(kind, trimmed).fold(
                            onSuccess = { onDone() },
                            onFailure = { error = it.message ?: "Could not save note." },
                        )
                        saving = false
                    }
                },
            ) { Text(submitLabel) }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, enabled = !saving) { Text("Cancel") }
        },
    )
}

@Composable
private fun AmendNoteDialog(
    initialBody: String,
    onDismiss: () -> Unit,
    onSubmit: suspend (String, String) -> Result<*>,
    onDone: () -> Unit,
) {
    var body by remember(initialBody) { mutableStateOf(initialBody) }
    var reason by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var saving by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    AlertDialog(
        onDismissRequest = { if (!saving) onDismiss() },
        title = { Text("Amend signed note") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                Text(
                    "The original note stays readable and is marked amended. Your amendment is signed immediately.",
                    fontSize = CcType.sm,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                error?.let { MdBanner(it, MdTone.Danger, onDismiss = { error = null }) }
                MdField(
                    label = "Reason for amendment",
                    value = reason,
                    onValueChange = { reason = it },
                    placeholder = "At least 3 characters",
                    enabled = !saving,
                )
                MdField(
                    label = "Corrected note",
                    value = body,
                    onValueChange = { body = it },
                    lines = 5,
                    enabled = !saving,
                )
            }
        },
        confirmButton = {
            Button(
                enabled = !saving,
                onClick = {
                    val trimmedBody = body.trim()
                    val trimmedReason = reason.trim()
                    if (trimmedReason.length < 3) {
                        error = "Reason must be at least 3 characters."
                        return@Button
                    }
                    if (trimmedBody.isEmpty()) {
                        error = "Corrected note cannot be empty."
                        return@Button
                    }
                    scope.launch {
                        saving = true
                        error = null
                        onSubmit(trimmedBody, trimmedReason).fold(
                            onSuccess = { onDone() },
                            onFailure = { error = it.message ?: "Could not amend note." },
                        )
                        saving = false
                    }
                },
            ) { Text("Sign amendment") }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, enabled = !saving) { Text("Cancel") }
        },
    )
}
