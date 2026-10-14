package com.mydocbd.feature.org

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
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

private val AUDIENCES = listOf("all", "doctor", "assistant", "patient", "admin")

/**
 * Announcements: one message to everyone in the organisation, or to one role.
 *
 * The audience is a choice rather than a default because an operational notice
 * meant for the desk should not land in 4,000 patients' notification lists.
 */
@Composable
fun OrgAnnouncementsScreen(repo: DynamicRepository) {
    var title by remember { mutableStateOf("") }
    var message by remember { mutableStateOf("") }
    var audience by remember { mutableStateOf("all") }

    val send = rememberAction {
        repo.post(
            "org/announcements",
            buildJsonObject {
                put("title", title.trim())
                put("message", message.trim())
                put("audience", audience)
            },
        ).map { res ->
            title = ""; message = ""
            "Sent to ${res.firstText("count", "sent", "recipients") ?: "everyone selected"}."
        }
    }

    MdScreen {
        send.message?.let { MdBanner(it, if (send.failed) MdTone.Danger else MdTone.Success, onDismiss = send.clear) }
        MdCard {
            MdCardHeader("New announcement")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                MdField("Title", title, { title = it })
                MdField("Message", message, { message = it }, lines = 4)
                Text("Who should see it?", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                MdChips(AUDIENCES, audience, { audience = it }, labels = { humanizeKey(it) })
                MdConfirmButton(
                    "Send announcement",
                    confirmTitle = "Send to $audience?",
                    confirmBody = "Everyone in that group gets a notification. It cannot be recalled.",
                    onConfirm = send.run,
                    modifier = Modifier.fillMaxWidth(),
                    enabled = title.trim().length > 1 && message.trim().length > 1,
                    loading = send.running,
                )
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}

/**
 * The organisation's doctors, with the one control an owner needs on a phone:
 * turning access on or off.
 */
@Composable
fun OrgDoctorsScreen(repo: DynamicRepository) {
    val remote = rememberRemote("org-doctors") { repo.get("org/doctors") }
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
                MdEmptyState("No doctors yet", "Add doctors from the web console, then manage them here.")
            } else {
                LazyColumn {
                    items(rows) { d ->
                        val id = d.firstText("id")
                        val active = d.bool("active") != false
                        MdRow(
                            title = d.firstText("name") ?: "Doctor",
                            subtitle = listOfNotNull(d.firstText("specialty", "speciality"), d.firstText("phone")).joinToString(" · ").ifBlank { null },
                            meta = d.firstText("email"),
                            badge = { MdBadge(if (active) "Active" else "Disabled", if (active) MdTone.Success else MdTone.Neutral) },
                            detail = {
                                Column {
                                    d.scalarPairs(limit = 20).forEach { (k, v) -> MdKeyValue(k, v) }
                                    if (id != null) {
                                        Spacer(Modifier.height(CcSpace.s2))
                                        MdConfirmButton(
                                            if (active) "Disable access" else "Enable access",
                                            confirmTitle = if (active) "Disable this doctor?" else "Enable this doctor?",
                                            confirmBody = if (active) {
                                                "They cannot sign in or prescribe until re-enabled. Their records stay."
                                            } else {
                                                "They can sign in and prescribe again."
                                            },
                                            onConfirm = {
                                                scope.launch {
                                                    repo.patch(
                                                        "org/doctors/$id/active",
                                                        buildJsonObject { put("active", !active) },
                                                    ).fold(
                                                        { note = if (active) "Access disabled." else "Access enabled."; failed = false },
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
