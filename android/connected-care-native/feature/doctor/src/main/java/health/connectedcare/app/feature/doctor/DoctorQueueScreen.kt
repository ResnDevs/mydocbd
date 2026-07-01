package health.connectedcare.app.feature.doctor

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import health.connectedcare.app.designsystem.component.CcAvatar
import health.connectedcare.app.designsystem.component.CcButton
import health.connectedcare.app.designsystem.component.CcButtonSize
import health.connectedcare.app.designsystem.component.CcButtonVariant
import health.connectedcare.app.designsystem.component.CcCard
import health.connectedcare.app.designsystem.theme.CcSpacing
import health.connectedcare.app.designsystem.theme.LocalCcColors
import health.connectedcare.app.model.QueueEntry
import health.connectedcare.app.ui.AsyncContent

@Composable
fun DoctorQueueScreen(vm: DoctorViewModel, onPrescribe: (patientId: String?) -> Unit, modifier: Modifier = Modifier) {
    val qs by vm.queueState.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current

    LaunchedEffect(Unit) { vm.refreshQueueState() }

    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.md)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text("Live queue", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
            CcButton("Call next", vm::callNext, size = CcButtonSize.SM)
        }

        AsyncContent(qs, onRetry = vm::refreshQueueState) { state ->
            state.current?.let { cur ->
                Text("Now consulting", style = MaterialTheme.typography.titleMedium, color = cc.success)
                CcCard(Modifier.fillMaxWidth()) {
                    Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.md), verticalAlignment = Alignment.CenterVertically) {
                        CcAvatar(cur.name ?: "Patient")
                        cur.token?.let { tok ->
                            Text("#$tok", style = MaterialTheme.typography.titleMedium, color = cc.primary)
                        }
                        Column(Modifier.weight(1f)) {
                            Text(cur.name ?: "Patient", style = MaterialTheme.typography.titleMedium, color = cc.heading)
                            cur.meta?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.muted) }
                            cur.initialDiagnosis?.let {
                                Text("Dx: $it", style = MaterialTheme.typography.bodySmall, color = cc.primary)
                            }
                        }
                    }
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                        CcButton(
                            "Prescribe",
                            { onPrescribe(cur.patientId) },
                            Modifier.weight(1f),
                            size = CcButtonSize.SM,
                        )
                        CcButton(
                            "Complete",
                            vm::complete,
                            Modifier.weight(1f),
                            size = CcButtonSize.SM,
                            variant = CcButtonVariant.SOFT,
                        )
                        CcButton(
                            "Skip",
                            vm::skip,
                            Modifier.weight(1f),
                            size = CcButtonSize.SM,
                            variant = CcButtonVariant.GHOST,
                        )
                    }
                }
            }

            val waiting = state.waiting
            Text(
                "Waiting (${waiting.size})",
                style = MaterialTheme.typography.titleMedium,
                color = cc.heading,
            )
            if (waiting.isEmpty()) {
                Text("Queue is empty.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            } else {
                LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                    items(waiting, key = { it.patientId ?: it.token.toString() }) { entry ->
                        WaitingRow(entry, { onPrescribe(entry.patientId) })
                    }
                }
            }
        }
    }
}

@Composable
private fun WaitingRow(e: QueueEntry, onPrescribe: () -> Unit) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.md), verticalAlignment = Alignment.CenterVertically) {
            CcAvatar(e.name ?: "Patient", size = 32.dp)
            e.token?.let { tok -> Text("#$tok", style = MaterialTheme.typography.titleSmall, color = cc.primary) }
            Column(Modifier.weight(1f)) {
                Text(e.name ?: "Patient", style = MaterialTheme.typography.bodyMedium, color = cc.heading)
                e.initialDiagnosis?.let {
                    Text("Dx: $it", style = MaterialTheme.typography.bodySmall, color = cc.primary)
                }
            }
            CcButton("Open", onPrescribe, size = CcButtonSize.SM, variant = CcButtonVariant.GHOST)
        }
    }
}
