package com.mydocbd.feature.doctor

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.Send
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
import com.mydocbd.designsystem.Md
import com.mydocbd.ui.*
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/**
 * Catalogue search with the doctor's own favourites.
 *
 * Favourites are the reason this is not a plain list: most doctors prescribe
 * from a personal set of 20–40 brands, and starring them turns catalogue search
 * from a lookup into a shortcut.
 */
@Composable
fun DrugSearchScreen(repo: DynamicRepository) {
    var q by remember { mutableStateOf("") }
    var onlyFavourites by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    val remote = rememberRemote(q to onlyFavourites) {
        if (onlyFavourites) repo.get("drugs/favorites")
        else repo.get("drugs?limit=60" + if (q.length > 1) "&q=$q" else "")
    }
    var note by remember { mutableStateOf<String?>(null) }

    Column(Modifier.fillMaxSize()) {
        Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
            MdSearchField(q, { q = it }, "Brand, generic, class or manufacturer")
            MdChips(
                listOf("All medicines", "My favourites"),
                if (onlyFavourites) "My favourites" else "All medicines",
                { onlyFavourites = it == "My favourites" },
            )
            note?.let { MdBanner(it, MdTone.Success, onDismiss = { note = null }) }
        }
        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows().filterIsInstance<JsonObject>()
            if (rows.isEmpty()) {
                MdEmptyState(
                    if (onlyFavourites) "No favourites yet" else "Nothing matched",
                    if (onlyFavourites) "Star a medicine and it shows up here." else "Type at least two letters.",
                )
            } else {
                LazyColumn {
                    items(rows) { d ->
                        val id = d.firstText("id")
                        val fav = d.bool("favorite") == true || d.bool("isFavorite") == true
                        MdRow(
                            title = d.firstText("name") ?: "Medicine",
                            subtitle = d.firstText("generic"),
                            meta = listOfNotNull(d.firstText("strength"), d.firstText("form"), d.firstText("manufacturer"))
                                .joinToString(" · ").ifBlank { null },
                            trailing = d.firstText("priceBdt", "price", "unitPrice")?.let { "৳$it" },
                            badge = if (fav) {
                                { MdBadge("Favourite", MdTone.Success) }
                            } else null,
                            detail = {
                                Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s1)) {
                                    d.scalarPairs(limit = 20).forEach { (k, v) -> MdKeyValue(k, v) }
                                    if (id != null) {
                                        Spacer(Modifier.height(CcSpace.s2))
                                        MdGhostButton(
                                            if (fav) "Remove from favourites" else "Add to favourites",
                                            onClick = {
                                                scope.launch {
                                                    val r = if (fav) repo.delete("drugs/$id/favorite")
                                                    else repo.post("drugs/$id/favorite")
                                                    note = r.fold(
                                                        { if (fav) "Removed from favourites." else "Added to favourites." },
                                                        { it.message },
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

/**
 * Overdue follow-ups, with the one action that matters — send the reminder.
 *
 * The list is derived server-side from prescriptions issued more than 30 days
 * ago with no visit since, so it needs no filters here.
 */
@Composable
fun FollowUpsScreen(repo: DynamicRepository) {
    val remote = rememberRemote("follow-ups") { repo.get("doctor/follow-ups") }
    val scope = rememberCoroutineScope()
    var note by remember { mutableStateOf<String?>(null) }

    Column(Modifier.fillMaxSize()) {
        note?.let { Box(Modifier.padding(CcSpace.s4)) { MdBanner(it, MdTone.Success, onDismiss = { note = null }) } }
        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows().filterIsInstance<JsonObject>()
            if (rows.isEmpty()) {
                MdEmptyState("Nobody is overdue", "Patients who have not returned within 30 days of a prescription appear here.")
            } else {
                LazyColumn {
                    items(rows) { r ->
                        val pid = r.firstText("id", "patientId")
                        val overdue = r.int("daysOverdue") ?: 0
                        MdRow(
                            title = r.firstText("name") ?: "Patient",
                            subtitle = r.firstText("lastDiagnosis"),
                            meta = r.firstText("phone"),
                            badge = { MdBadge(if (overdue > 0) "$overdue days overdue" else "Due", if (overdue > 30) MdTone.Danger else MdTone.Warning) },
                            detail = {
                                Column {
                                    r.scalarPairs(limit = 20).forEach { (k, v) -> MdKeyValue(k, v) }
                                    if (pid != null) {
                                        Spacer(Modifier.height(CcSpace.s2))
                                        MdGhostButton("Send a reminder", onClick = {
                                            scope.launch {
                                                note = repo.post("doctor/follow-ups/$pid/remind")
                                                    .fold({ "Reminder sent." }, { it.message })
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
 * The clinical assistant chat.
 *
 * History is kept in the composition and sent with each turn, because the
 * endpoint is stateless — it takes the whole conversation every time.
 */
@Composable
fun AiChatScreen(repo: DynamicRepository) {
    data class Turn(val role: String, val text: String)

    val turns = remember { mutableStateListOf<Turn>() }
    var draft by remember { mutableStateOf("") }
    var sending by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()

    fun send() {
        val message = draft.trim()
        if (message.isEmpty() || sending) return
        draft = ""
        turns.add(Turn("user", message))
        sending = true
        error = null
        scope.launch {
            val body = buildJsonObject {
                put("message", message)
                put("history", kotlinx.serialization.json.buildJsonArray {
                    turns.dropLast(1).takeLast(10).forEach { t ->
                        add(buildJsonObject { put("role", t.role); put("content", t.text) })
                    }
                })
            }
            repo.post("ai/chat", body).fold(
                { res -> turns.add(Turn("assistant", res.firstText("reply", "message", "answer", "content") ?: "No answer came back.")) },
                { error = it.message },
            )
            sending = false
        }
    }

    Column(Modifier.fillMaxSize()) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
            if (turns.isEmpty()) {
                MdEmptyState("Ask a clinical question", "Interactions, dose ranges, differential prompts. Always confirm before acting.")
            }
            turns.forEach { t ->
                val mine = t.role == "user"
                Row(Modifier.fillMaxWidth(), horizontalArrangement = if (mine) Arrangement.End else Arrangement.Start) {
                    Box(
                        Modifier.widthIn(max = 300.dp)
                            .clip(androidx.compose.foundation.shape.RoundedCornerShape(CcRadius.card))
                            .background(if (mine) Md.accent.tint else MaterialTheme.colorScheme.surface)
                            .padding(CcSpace.s3),
                    ) {
                        Text(t.text, fontSize = CcType.base, color = MaterialTheme.colorScheme.onSurface)
                    }
                }
            }
            if (sending) Text("Thinking…", fontSize = CcType.sm, color = MaterialTheme.colorScheme.onSurfaceVariant)
            error?.let { MdBanner(it, MdTone.Danger, onDismiss = { error = null }) }
        }
        HorizontalDivider(color = MaterialTheme.colorScheme.outline)
        Row(
            Modifier.fillMaxWidth().padding(CcSpace.s3),
            horizontalArrangement = Arrangement.spacedBy(CcSpace.s2),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            OutlinedTextField(
                value = draft,
                onValueChange = { draft = it },
                placeholder = { Text("Ask something") },
                modifier = Modifier.weight(1f),
                maxLines = 3,
            )
            IconButton(onClick = ::send, enabled = draft.isNotBlank() && !sending) {
                Icon(Icons.Filled.Send, contentDescription = "Send", tint = Md.accent.primary)
            }
        }
    }
}

/**
 * Help & FAQ, read from the CMS the web reads — one source, so an answer edited
 * for the website is the answer on the phone.
 */
@Composable
fun HelpScreen(repo: DynamicRepository, portal: String) {
    val remote = rememberRemote(portal) { repo.get("content") }
    MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
        val obj = remote.data.jobj()
        val faqs = obj?.entries
            ?.filter { it.key.contains("faq", ignoreCase = true) }
            ?.mapNotNull { (k, v) -> v.asText()?.let { humanizeKey(k.substringAfterLast('.')) to it } }
            .orEmpty()

        MdScreen {
            MdCard {
                MdCardHeader("Getting help")
                Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                    Text(
                        "Your organisation's admin can reset a password, change a chamber or fix a role. " +
                            "For anything clinical, the answer is in the patient's record, not here.",
                        fontSize = CcType.base,
                        color = MaterialTheme.colorScheme.onSurface,
                    )
                }
            }
            if (faqs.isEmpty()) {
                MdCard { MdEmptyState("No published FAQ yet", "Answers added in the CMS appear here.") }
            } else {
                MdCard {
                    MdCardHeader("Frequently asked", badge = { MdBadge("${faqs.size}") })
                    faqs.forEach { (q, a) ->
                        Column(Modifier.padding(horizontal = CcSpace.s4, vertical = CcSpace.s3)) {
                            Text(q, fontWeight = FontWeight.SemiBold, fontSize = CcType.base, color = MaterialTheme.colorScheme.onSurface)
                            Text(a, fontSize = CcType.sm, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                    }
                }
            }
            Spacer(Modifier.height(CcSpace.s8))
        }
    }
}
