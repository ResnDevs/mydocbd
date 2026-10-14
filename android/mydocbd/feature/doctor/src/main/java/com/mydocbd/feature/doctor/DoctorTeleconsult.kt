package com.mydocbd.feature.doctor

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import com.mydocbd.data.DynamicRepository
import com.mydocbd.designsystem.CcSpace
import com.mydocbd.ui.*
import kotlinx.serialization.json.JsonObject

/**
 * Video appointments, and the call behind each one.
 *
 * Only appointments the server marked `video` are listed: an in-person slot has
 * no room, and offering a Join button that fails is worse than not offering one.
 */
@Composable
fun TeleconsultScreen(repo: DynamicRepository) {
    var inCall by remember { mutableStateOf<String?>(null) }

    val active = inCall
    if (active != null) {
        MdTeleconsult(active, repo::get, onBack = { inCall = null })
        return
    }

    val remote = rememberRemote("tele-appts") { repo.get("appointments?limit=200") }

    Column(Modifier.fillMaxSize()) {
        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val video = remote.data.findRows()
                .filterIsInstance<JsonObject>()
                .filter { it.firstText("type") == "video" }

            if (video.isEmpty()) {
                MdEmptyState(
                    "No video appointments",
                    "Slots booked as a video consultation appear here with a button to join.",
                    Icons.Filled.Videocam,
                )
            } else {
                LazyColumn {
                    item {
                        Box(Modifier.padding(CcSpace.s4)) {
                            MdBanner(
                                "The room opens inside the app and needs the camera and microphone. " +
                                    "Both ends join the same room from their own appointment.",
                                MdTone.Info,
                            )
                        }
                    }
                    items(video) { a ->
                        val status = a.firstText("status")
                        val joinable = status?.lowercase() !in listOf("cancelled", "canceled", "completed", "no_show")
                        MdRow(
                            title = a.firstText("name", "patient.name") ?: "Patient",
                            subtitle = a.firstText("time", "slotAt"),
                            meta = a.firstText("meta", "initialDiagnosis"),
                            badge = status?.let { s -> { MdBadge(humanizeKey(s), toneFor(s)) } },
                            detail = {
                                Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                                    a.scalarPairs(limit = 14).forEach { (k, v) -> MdKeyValue(k, v) }
                                    if (joinable) {
                                        MdPrimaryButton(
                                            "Join the call",
                                            { inCall = a.firstText("id") },
                                            Modifier.fillMaxWidth(),
                                        )
                                    } else {
                                        Text(
                                            "This appointment is ${status?.lowercase()}, so there is no call to join.",
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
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
