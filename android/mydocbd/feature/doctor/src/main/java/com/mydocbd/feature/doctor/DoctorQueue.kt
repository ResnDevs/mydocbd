package com.mydocbd.feature.doctor

import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import com.mydocbd.data.DynamicRepository
import com.mydocbd.designsystem.CcSpace
import com.mydocbd.designsystem.CcType
import com.mydocbd.ui.*
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/**
 * The consulting queue: who is in the room, who is next, and the four actions
 * that move it.
 *
 * The chamber is chosen here rather than assumed, because a doctor with two
 * chambers calling the next patient into the wrong one is worse than one extra
 * tap — and `queue/state` is meaningless without a chamber id.
 */
@Composable
fun DoctorQueueScreen(repo: DynamicRepository) {
    val chambers = rememberRemote("chambers") { repo.get("chambers") }
    var chamberId by remember { mutableStateOf<String?>(null) }

    MdPageState(chambers.loading, chambers.error, onRetry = chambers.reload) {
        val rows = chambers.data.findRows().filterIsInstance<JsonObject>()
        if (rows.isEmpty()) {
            MdEmptyState(
                "No chamber yet",
                "Add a chamber under My Chambers before the queue can run.",
                Icons.Filled.Groups,
            )
            return@MdPageState
        }
        val selected = chamberId ?: rows.first().firstText("id")
        Column(Modifier.fillMaxSize()) {
            if (rows.size > 1) {
                Box(Modifier.padding(horizontal = CcSpace.s4, vertical = CcSpace.s3)) {
                    MdChips(
                        options = rows.mapNotNull { it.firstText("id") },
                        selected = selected,
                        onSelect = { chamberId = it },
                        labels = { id -> rows.firstOrNull { it.firstText("id") == id }?.firstText("name") ?: "Chamber" },
                    )
                }
            }
            selected?.let { QueueBody(repo, it) }
        }
    }
}

@Composable
private fun QueueBody(repo: DynamicRepository, chamberId: String) {
    val queue = rememberRemote(chamberId) { repo.get("queue/state?chamberId=$chamberId") }

    val body = buildJsonObject { put("chamberId", chamberId) }
    val callNext = rememberAction(onDone = queue.reload) {
        repo.post("queue/call-next", body).map { "Called the next patient in." }
    }
    val complete = rememberAction(onDone = queue.reload) {
        repo.post("queue/complete", body).map { "Visit completed." }
    }
    val skip = rememberAction(onDone = queue.reload) {
        repo.post("queue/skip", body).map { "Patient skipped." }
    }

    MdPageState(queue.loading, queue.error, onRetry = queue.reload) {
        val data = queue.data
        val current = data.at("current").jobj()
        val waiting = data.at("waiting").list().filterIsInstance<JsonObject>()
        val paused = data.bool("paused") == true

        val pause = rememberAction(onDone = queue.reload) {
            repo.post("queue/pause", buildJsonObject { put("chamberId", chamberId); put("paused", !paused) })
                .map { if (paused) "Queue resumed." else "Queue paused — nobody new is called." }
        }

        MdScreen {
            listOf(callNext, complete, skip, pause).firstOrNull { it.message != null }?.let { a ->
                MdBanner(a.message!!, if (a.failed) MdTone.Danger else MdTone.Success, onDismiss = a.clear)
            }
            if (paused) MdBanner("This queue is paused.", MdTone.Warning)

            MdCard {
                MdCardHeader(
                    "In the room",
                    badge = { MdBadge(if (current != null) "Consulting" else "Empty", if (current != null) MdTone.Info else MdTone.Neutral) },
                )
                Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                    if (current == null) {
                        Text(
                            "Nobody is in the room. Call the next patient when you are ready.",
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            fontSize = CcType.base,
                        )
                    } else {
                        Text(
                            "${current.firstText("token") ?: "—"} · ${current.firstText("name") ?: "Patient"}",
                            fontWeight = FontWeight.Bold,
                            fontSize = CcType.lg,
                            color = MaterialTheme.colorScheme.onSurface,
                        )
                        current.firstText("meta")?.let {
                            Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = CcType.base)
                        }
                        current.firstText("initialDiagnosis")?.let {
                            Text("Desk note: $it", color = MaterialTheme.colorScheme.primary, fontSize = CcType.sm, fontWeight = FontWeight.SemiBold)
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                        MdPrimaryButton(
                            "Call next",
                            callNext.run,
                            Modifier.weight(1f),
                            enabled = waiting.isNotEmpty() && !paused,
                            loading = callNext.running,
                        )
                        MdGhostButton("Complete", complete.run, Modifier.weight(1f), enabled = current != null)
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                        MdGhostButton("Skip", skip.run, Modifier.weight(1f), enabled = current != null)
                        MdGhostButton(if (paused) "Resume queue" else "Pause queue", pause.run, Modifier.weight(1f))
                    }
                }
            }

            MdCard {
                MdCardHeader("Waiting", badge = { MdBadge("${waiting.size}", MdTone.Warning) })
                if (waiting.isEmpty()) {
                    MdEmptyState("Queue is empty", "Patients checked in at the desk — or by QR — appear here.")
                } else {
                    waiting.forEach { e ->
                        MdRow(
                            title = e.firstText("name") ?: "Patient",
                            subtitle = e.firstText("meta"),
                            meta = e.firstText("initialDiagnosis")?.let { "Desk note: $it" },
                            lead = e.firstText("token"),
                            badge = e.firstText("status")?.let { s -> { MdBadge(s, toneFor(s)) } },
                        )
                    }
                }
            }
            Spacer(Modifier.height(CcSpace.s8))
        }
    }
}
