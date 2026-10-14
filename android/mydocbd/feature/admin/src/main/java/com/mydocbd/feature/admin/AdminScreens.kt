package com.mydocbd.feature.admin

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
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

private val STAFF_ROLES = listOf("assistant", "admin", "lab_tech")

/**
 * Staff invitations.
 *
 * An invite rather than an account: the server mails a one-time link and the
 * person sets their own password, so no admin ever types — or knows — someone
 * else's credential.
 */
@Composable
fun AdminStaffScreen(repo: DynamicRepository) {
    val remote = rememberRemote("staff") { repo.get("admin/staff") }
    var name by remember { mutableStateOf("") }
    var contact by remember { mutableStateOf("") }
    var role by remember { mutableStateOf("assistant") }

    val invite = rememberAction(onDone = remote.reload) {
        repo.post(
            "admin/staff/invites",
            buildJsonObject {
                put("name", name.trim())
                // The API accepts either; send whichever this looks like.
                if (contact.contains("@")) put("email", contact.trim()) else put("phone", contact.trim())
                put("role", role)
            },
        ).map {
            name = ""; contact = ""
            "Invitation sent. They set their own password from the link."
        }
    }

    MdScreen {
        invite.message?.let { MdBanner(it, if (invite.failed) MdTone.Danger else MdTone.Success, onDismiss = invite.clear) }
        MdCard {
            MdCardHeader("Invite a staff member")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                MdField("Full name", name, { name = it })
                MdField("Mobile or email", contact, { contact = it }, placeholder = "01… or name@clinic.com")
                Text("Role", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                MdChips(STAFF_ROLES, role, { role = it }, labels = { humanizeKey(it) })
                MdPrimaryButton(
                    "Send invitation",
                    invite.run,
                    Modifier.fillMaxWidth(),
                    enabled = name.isNotBlank() && contact.isNotBlank(),
                    loading = invite.running,
                )
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows().filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Staff", badge = { MdBadge("${rows.size}") })
                if (rows.isEmpty()) {
                    MdEmptyState("Nobody on staff yet")
                } else {
                    rows.forEach { s ->
                        MdRow(
                            title = s.firstText("name") ?: "Staff",
                            subtitle = listOfNotNull(s.firstText("role")?.let { humanizeKey(it) }, s.firstText("phone")).joinToString(" · ").ifBlank { null },
                            meta = s.firstText("email"),
                            badge = s.firstText("status")?.let { st -> { MdBadge(humanizeKey(st), toneFor(st)) } },
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}

/**
 * Feature flags for this organisation.
 *
 * The endpoint replaces the whole map, so the screen sends every flag back —
 * sending only the one that changed would silently clear the rest.
 */
@Composable
fun FeatureFlagsScreen(repo: DynamicRepository) {
    val remote = rememberRemote("flags") { repo.get("admin/feature-flags") }
    val edits = remember { mutableStateMapOf<String, Boolean>() }
    val scope = rememberCoroutineScope()
    var note by remember { mutableStateOf<String?>(null) }
    var failed by remember { mutableStateOf(false) }

    MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
        val flags = (remote.data.at("flags") ?: remote.data).jobj()
        val entries = flags?.entries
            ?.mapNotNull { (k, v) -> (v as? JsonPrimitive)?.content?.let { c -> k to (c == "true") } }
            .orEmpty()

        MdScreen {
            note?.let { MdBanner(it, if (failed) MdTone.Danger else MdTone.Success, onDismiss = { note = null }) }
            MdCard {
                MdCardHeader("Feature flags", badge = { MdBadge("${entries.size}") })
                if (entries.isEmpty()) {
                    MdEmptyState("No flags set", "Flags created on the web appear here.")
                } else {
                    entries.forEach { (key, serverValue) ->
                        val value = edits[key] ?: serverValue
                        Row(
                            Modifier.fillMaxWidth().padding(horizontal = CcSpace.s4, vertical = CcSpace.s2),
                            verticalAlignment = androidx.compose.ui.Alignment.CenterVertically,
                        ) {
                            Text(
                                humanizeKey(key),
                                fontSize = CcType.base,
                                color = MaterialTheme.colorScheme.onSurface,
                                modifier = Modifier.weight(1f),
                            )
                            Switch(checked = value, onCheckedChange = { edits[key] = it })
                        }
                        HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                    }
                }
            }
            if (edits.isNotEmpty()) {
                MdPrimaryButton(
                    "Save ${edits.size} change${if (edits.size == 1) "" else "s"}",
                    onClick = {
                        scope.launch {
                            val merged = buildJsonObject {
                                put("flags", buildJsonObject {
                                    entries.forEach { (k, v) -> put(k, edits[k] ?: v) }
                                })
                            }
                            repo.put("admin/feature-flags", merged).fold(
                                { note = "Flags saved."; failed = false; edits.clear() },
                                { note = it.message; failed = true },
                            )
                            remote.reload()
                        }
                    },
                    Modifier.fillMaxWidth(),
                )
            }
            Spacer(Modifier.height(CcSpace.s8))
        }
    }
}
