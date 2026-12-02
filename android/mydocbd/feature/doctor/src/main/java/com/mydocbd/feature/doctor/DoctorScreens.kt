package com.mydocbd.feature.doctor

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.PersonSearch
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import com.mydocbd.data.DynamicRepository
import com.mydocbd.designsystem.CcSpace
import com.mydocbd.designsystem.CcType
import com.mydocbd.model.Patient
import com.mydocbd.ui.*

@Composable
fun DoctorDashboardScreen(vm: DashboardViewModel) {
    val s by vm.state.collectAsState()
    MdPageState(s.loading, s.error, onRetry = vm::load) {
        val d = s.data ?: return@MdPageState
        Column(
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(CcSpace.s4),
            verticalArrangement = Arrangement.spacedBy(CcSpace.s4),
        ) {
            // KPI row — the figures the web dashboard leads with. Intrinsic height
            // so a two-line label does not leave the other tiles short.
            Row(
                horizontalArrangement = Arrangement.spacedBy(CcSpace.s3),
                modifier = Modifier.fillMaxWidth().height(IntrinsicSize.Min),
            ) {
                d.kpis.take(3).forEach { k ->
                    MdStatTile(k.value, k.label, Modifier.weight(1f).fillMaxHeight())
                }
            }

            MdCard {
                MdCardHeader(
                    "Now consulting",
                    badge = { MdBadge(if (d.current != null) "In progress" else "Nobody", if (d.current != null) MdTone.Info else MdTone.Neutral) },
                )
                // Bound locally: `current` is a cross-module property, so Kotlin
                // cannot smart-cast it after the null check.
                val current = d.current
                Column(Modifier.padding(CcSpace.s4)) {
                    if (current == null) {
                        Text("No patient in the room.", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = CcType.base)
                    } else {
                        Text(current.name, fontWeight = FontWeight.Bold, fontSize = CcType.lg)
                        Text(current.meta, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = CcType.base)
                        current.initialDiagnosis?.let {
                            Text("Dx: $it", color = MaterialTheme.colorScheme.primary, fontSize = CcType.sm, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            }

            MdCard {
                MdCardHeader("Live queue", badge = { MdBadge("${d.queuePreview.size} waiting", MdTone.Warning) })
                if (d.queuePreview.isEmpty()) {
                    MdEmptyState("Queue is empty", "Patients checked in at the desk appear here.")
                } else {
                    d.queuePreview.take(6).forEach { row ->
                        Row(
                            Modifier.fillMaxWidth().padding(horizontal = CcSpace.s4, vertical = CcSpace.s3),
                            horizontalArrangement = Arrangement.spacedBy(CcSpace.s3),
                        ) {
                            Text(row.token, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                            Column(Modifier.weight(1f)) {
                                Text(row.name, fontWeight = FontWeight.SemiBold, fontSize = CcType.base, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text(row.meta, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = CcType.sm)
                            }
                        }
                        HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                    }
                }
            }

            MdCard {
                MdCardHeader("Today's schedule", badge = { MdBadge("${d.todayAppointments.size}") })
                if (d.todayAppointments.isEmpty()) {
                    MdEmptyState("No confirmed appointments today")
                } else {
                    d.todayAppointments.forEach { a ->
                        Row(
                            Modifier.fillMaxWidth().padding(horizontal = CcSpace.s4, vertical = CcSpace.s3),
                            horizontalArrangement = Arrangement.spacedBy(CcSpace.s3),
                        ) {
                            Column(Modifier.weight(1f)) {
                                Text(a.name, fontWeight = FontWeight.SemiBold, fontSize = CcType.base)
                                Text("${a.type} · ${a.status}", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = CcType.sm)
                            }
                        }
                        HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                    }
                }
            }
        }
    }
}

@Composable
fun DoctorPatientsScreen(vm: PatientsViewModel, repo: DynamicRepository) {
    val s by vm.state.collectAsState()
    val q by vm.query.collectAsState()
    var selected by remember { mutableStateOf<Patient?>(null) }

    selected?.let { patient ->
        PatientNotesScreen(patient = patient, repo = repo, onBack = { selected = null })
        return
    }

    Column(Modifier.fillMaxSize()) {
        OutlinedTextField(
            value = q,
            onValueChange = vm::setQuery,
            placeholder = { Text("Search by name, mobile or ID") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth().padding(CcSpace.s4),
        )
        MdPageState(s.loading, s.error, onRetry = vm::load) {
            val list = s.data.orEmpty()
            if (list.isEmpty()) {
                MdEmptyState("No patients found", "Try a different name or mobile number.", Icons.Filled.PersonSearch)
            } else {
                LazyColumn {
                    items(list, key = { it.id }) { p ->
                        Row(
                            Modifier
                                .fillMaxWidth()
                                .clickable { selected = p }
                                .padding(horizontal = CcSpace.s4, vertical = CcSpace.s3),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(CcSpace.s2),
                        ) {
                            Column(Modifier.weight(1f)) {
                                Text(p.name, fontWeight = FontWeight.SemiBold, fontSize = CcType.base)
                                Text(
                                    "${p.age}${p.sex} · ${p.blood} · ${p.phone}",
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    fontSize = CcType.sm,
                                )
                            }
                            Icon(
                                Icons.Filled.ChevronRight,
                                contentDescription = "Open clinical notes",
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                    }
                }
            }
        }
    }
}
