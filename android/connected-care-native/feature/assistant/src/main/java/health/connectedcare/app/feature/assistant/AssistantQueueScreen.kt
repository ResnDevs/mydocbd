package health.connectedcare.app.feature.assistant

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import health.connectedcare.app.designsystem.component.CcButton
import health.connectedcare.app.designsystem.component.CcButtonSize
import health.connectedcare.app.designsystem.component.CcButtonVariant
import health.connectedcare.app.designsystem.component.CcCard
import health.connectedcare.app.designsystem.component.CcTextField
import health.connectedcare.app.designsystem.theme.CcSpacing
import health.connectedcare.app.designsystem.theme.LocalCcColors
import health.connectedcare.app.model.CheckInRequest
import health.connectedcare.app.model.QueueEntry
import health.connectedcare.app.ui.AsyncContent

@Composable
fun AssistantQueueScreen(vm: AssistantViewModel, modifier: Modifier = Modifier) {
    val queueState by vm.queueState.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    var showCheckIn by rememberSaveable { mutableStateOf(false) }
    var patientName by rememberSaveable { mutableStateOf("") }
    var patientPhone by rememberSaveable { mutableStateOf("") }
    var initialDx by rememberSaveable { mutableStateOf("") }
    var checkInMessage by rememberSaveable { mutableStateOf("") }
    var checkInBusy by rememberSaveable { mutableStateOf(false) }

    LaunchedEffect(Unit) { vm.refreshQueue() }

    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.md)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text("Queue", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
            Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                CcButton("Call next", vm::callNext, size = CcButtonSize.SM, variant = CcButtonVariant.SOFT)
                CcButton("Check in", { showCheckIn = !showCheckIn }, size = CcButtonSize.SM)
            }
        }

        if (showCheckIn) {
            CcCard(Modifier.fillMaxWidth()) {
                Text("Check-in patient", style = MaterialTheme.typography.titleSmall, color = cc.muted)
                CcTextField(patientName, { patientName = it }, "Patient name")
                CcTextField(patientPhone, { patientPhone = it }, "Mobile (optional)", keyboardType = KeyboardType.Phone)
                CcTextField(initialDx, { initialDx = it }, "Initial complaint (optional)")
                CcButton("Add to queue", {
                    if (patientName.isBlank()) { checkInMessage = "Enter patient name."; return@CcButton }
                    checkInBusy = true
                    vm.checkIn(
                        CheckInRequest(
                            name = patientName.trim(),
                            phone = patientPhone.trim().ifBlank { null },
                            initialDiagnosis = initialDx.trim().ifBlank { null },
                        ),
                    ) { err ->
                        checkInBusy = false
                        checkInMessage = err ?: "Checked in!"
                        if (err == null) {
                            patientName = ""; patientPhone = ""; initialDx = ""
                            showCheckIn = false
                        }
                    }
                }, Modifier.fillMaxWidth(), enabled = !checkInBusy)
                if (checkInMessage.isNotBlank()) {
                    Text(checkInMessage, color = if (checkInMessage == "Checked in!") cc.success else cc.danger,
                        style = MaterialTheme.typography.bodySmall)
                }
            }
        }

        AsyncContent(queueState, onRetry = vm::refreshQueue) { state ->
            state.current?.let { cur ->
                Text("Now consulting", style = MaterialTheme.typography.titleSmall, color = cc.success)
                QueueEntryCard(cur)
            }
            Text("Waiting (${state.waiting.size})", style = MaterialTheme.typography.titleMedium, color = cc.heading)
            if (state.waiting.isEmpty()) {
                Text("Queue is empty.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            } else {
                LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                    items(state.waiting, key = { it.patientId ?: it.token.toString() }) { QueueEntryCard(it) }
                }
            }
        }
    }
}

@Composable
private fun QueueEntryCard(e: QueueEntry) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.md), verticalAlignment = Alignment.CenterVertically) {
            e.token?.let { tok -> Text("#$tok", style = MaterialTheme.typography.titleSmall, color = cc.primary) }
            Column(Modifier.weight(1f)) {
                Text(e.name ?: "Patient", style = MaterialTheme.typography.bodyMedium, color = cc.heading)
                e.initialDiagnosis?.let {
                    Text("Complaint: $it", style = MaterialTheme.typography.bodySmall, color = cc.muted)
                }
            }
        }
    }
}
