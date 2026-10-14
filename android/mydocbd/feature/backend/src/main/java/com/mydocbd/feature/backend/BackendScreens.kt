package com.mydocbd.feature.backend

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

private val ROLES = listOf("all", "doctor", "assistant", "patient", "admin")

/**
 * Platform broadcast.
 *
 * Confirmed before it sends and scoped by role, because the unscoped version of
 * this button reaches every account on the platform at once.
 */
@Composable
fun BroadcastScreen(repo: DynamicRepository) {
    var title by remember { mutableStateOf("") }
    var message by remember { mutableStateOf("") }
    var role by remember { mutableStateOf("all") }

    val send = rememberAction {
        repo.post(
            "platform/notifications/broadcast",
            buildJsonObject {
                put("title", title.trim())
                put("message", message.trim())
                put("role", role)
            },
        ).map { res ->
            title = ""; message = ""
            "Delivered to ${res.firstText("count", "sent", "recipients") ?: "the selected accounts"}."
        }
    }

    MdScreen {
        send.message?.let { MdBanner(it, if (send.failed) MdTone.Danger else MdTone.Success, onDismiss = send.clear) }
        MdBanner("This reaches real accounts across every organisation on the platform.", MdTone.Warning)
        MdCard {
            MdCardHeader("Broadcast a notification")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                MdField("Title", title, { title = it })
                MdField("Message", message, { message = it }, lines = 4)
                Text("Which accounts?", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                MdChips(ROLES, role, { role = it }, labels = { humanizeKey(it) })
                MdConfirmButton(
                    "Send broadcast",
                    confirmTitle = "Send to every $role account?",
                    confirmBody = "Every matching account on the platform is notified. It cannot be recalled.",
                    onConfirm = send.run,
                    modifier = Modifier.fillMaxWidth(),
                    enabled = title.isNotBlank() && message.isNotBlank(),
                    loading = send.running,
                )
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}

/**
 * Backups: what exists, and the one button that makes another.
 *
 * Running a backup is safe to repeat, so it is a plain button; restoring is not
 * offered here at all — a restore from a phone is not a decision this app should
 * make easy.
 */
@Composable
fun BackupsScreen(repo: DynamicRepository) {
    val remote = rememberRemote("backups") { repo.get("platform/backups") }
    val run = rememberAction(onDone = remote.reload) {
        repo.post("platform/backups/run").map { "Backup started." }
    }

    MdScreen {
        run.message?.let { MdBanner(it, if (run.failed) MdTone.Danger else MdTone.Success, onDismiss = run.clear) }
        MdPrimaryButton("Run a backup now", run.run, Modifier.fillMaxWidth(), loading = run.running)
        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows().filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Backups", badge = { MdBadge("${rows.size}") })
                if (rows.isEmpty()) {
                    MdEmptyState("No backup recorded", "Run one to create the first.")
                } else {
                    rows.forEach { b ->
                        MdRow(
                            title = b.firstText("name", "file", "key") ?: "Backup",
                            subtitle = b.firstText("createdAt", "at"),
                            trailing = b.firstText("size", "bytes"),
                            badge = b.firstText("status")?.let { s -> { MdBadge(humanizeKey(s), toneFor(s)) } },
                        )
                    }
                }
            }
        }
        Text(
            "Restoring a backup is deliberately not available on the phone.",
            fontSize = CcType.xs,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Spacer(Modifier.height(CcSpace.s8))
    }
}

/**
 * Platform users, with the two recovery actions support actually needs on a phone.
 *
 * Resetting a password does not reveal one — the server generates and sends it —
 * so the screen never displays a credential.
 */
@Composable
fun PlatformUsersScreen(repo: DynamicRepository) {
    var q by remember { mutableStateOf("") }
    val remote = rememberRemote(q) { repo.get("platform/users?limit=50" + if (q.length > 1) "&q=$q" else "") }
    val scope = rememberCoroutineScope()
    var note by remember { mutableStateOf<String?>(null) }
    var failed by remember { mutableStateOf(false) }

    Column(Modifier.fillMaxSize()) {
        Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
            MdSearchField(q, { q = it }, "Name, mobile or email")
            note?.let { MdBanner(it, if (failed) MdTone.Danger else MdTone.Success, onDismiss = { note = null }) }
        }
        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows().filterIsInstance<JsonObject>()
            if (rows.isEmpty()) {
                MdEmptyState("No user matched", "Search by mobile number for the closest match.")
            } else {
                LazyColumn {
                    items(rows) { u ->
                        val id = u.firstText("id")
                        val active = u.bool("active") != false
                        MdRow(
                            title = u.firstText("name") ?: "User",
                            subtitle = listOfNotNull(u.firstText("role")?.let { humanizeKey(it) }, u.firstText("phone")).joinToString(" · ").ifBlank { null },
                            meta = u.firstText("organizationName", "organization.name", "email"),
                            badge = { MdBadge(if (active) "Active" else "Disabled", if (active) MdTone.Success else MdTone.Neutral) },
                            detail = {
                                Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                                    u.scalarPairs(limit = 24).forEach { (k, v) -> MdKeyValue(k, v) }
                                    if (id != null) {
                                        MdConfirmButton(
                                            if (active) "Disable this account" else "Enable this account",
                                            confirmTitle = if (active) "Disable?" else "Enable?",
                                            confirmBody = if (active) "They cannot sign in until re-enabled." else "They can sign in again.",
                                            onConfirm = {
                                                scope.launch {
                                                    repo.patch("platform/users/$id", buildJsonObject { put("active", !active) }).fold(
                                                        { note = "Account updated."; failed = false },
                                                        { note = it.message; failed = true },
                                                    )
                                                    remote.reload()
                                                }
                                            },
                                        )
                                        MdConfirmButton(
                                            "Reset their password",
                                            confirmTitle = "Reset password?",
                                            confirmBody = "The server generates a new password and sends it to them. Nobody here sees it.",
                                            onConfirm = {
                                                scope.launch {
                                                    repo.post("platform/users/$id/reset-password").fold(
                                                        { note = "Password reset and sent to the account holder."; failed = false },
                                                        { note = it.message; failed = true },
                                                    )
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
