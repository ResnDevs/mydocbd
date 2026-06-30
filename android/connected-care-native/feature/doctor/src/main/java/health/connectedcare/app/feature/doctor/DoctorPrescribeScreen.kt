package health.connectedcare.app.feature.doctor

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import health.connectedcare.app.designsystem.component.CcButton
import health.connectedcare.app.designsystem.component.CcButtonSize
import health.connectedcare.app.designsystem.component.CcButtonVariant
import health.connectedcare.app.designsystem.component.CcCard
import health.connectedcare.app.designsystem.component.CcTextField
import health.connectedcare.app.designsystem.theme.CcSpacing
import health.connectedcare.app.designsystem.theme.LocalCcColors
import health.connectedcare.app.model.Drug
import health.connectedcare.app.model.IssuePrescriptionRequest
import health.connectedcare.app.model.PrescriptionLine
import health.connectedcare.app.ui.AsyncContent

data class MedLine(
    val name: String,
    val generic: String?,
    var dose: String = "1 tablet",
    var timing: String = "After food",
    var duration: String = "7 days",
)

@Composable
fun DoctorPrescribeScreen(
    patientId: String?,
    vm: DoctorViewModel,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val cc = LocalCcColors.current
    val drugs by vm.drugs.collectAsStateWithLifecycle()

    var dx by rememberSaveable { mutableStateOf("") }
    var drugSearch by rememberSaveable { mutableStateOf("") }
    var note by rememberSaveable { mutableStateOf("") }
    val meds = remember { mutableStateListOf<MedLine>() }
    var message by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var issued by remember { mutableStateOf(false) }

    Column(
        modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(CcSpacing.lg),
        verticalArrangement = Arrangement.spacedBy(CcSpacing.md),
    ) {
        TextButton(onClick = onBack) { Text("← Back") }
        Text("New prescription", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        if (patientId == null) Text("Walk-in patient", style = MaterialTheme.typography.bodySmall, color = cc.muted)

        CcCard(Modifier.fillMaxWidth()) {
            Text("Diagnosis (Dx)", style = MaterialTheme.typography.titleSmall, color = cc.muted)
            CcTextField(dx, { dx = it }, "Enter diagnosis")
        }

        CcCard(Modifier.fillMaxWidth()) {
            Text("Add medicines", style = MaterialTheme.typography.titleSmall, color = cc.muted)
            CcTextField(drugSearch, {
                drugSearch = it
                vm.searchDrugs(it)
            }, "Search drug name or generic")

            when (val r = drugs) {
                null -> {}
                else -> AsyncContent(r) { list ->
                    if (list.isNotEmpty() && drugSearch.length >= 2) {
                        LazyColumn(
                            Modifier.heightIn(max = 200.dp),
                            verticalArrangement = Arrangement.spacedBy(CcSpacing.xs),
                        ) {
                            items(list.take(8), key = { it.id }) { drug ->
                                DrugSuggestion(drug) {
                                    if (meds.none { m -> m.name == drug.name }) {
                                        meds.add(MedLine(drug.name, drug.generic))
                                    }
                                    drugSearch = ""
                                    vm.searchDrugs("")
                                }
                            }
                        }
                    }
                }
            }

            if (meds.isNotEmpty()) {
                HorizontalDivider()
                meds.forEachIndexed { i, med ->
                    MedLineEditor(med,
                        onDoseChange = { meds[i] = meds[i].copy(dose = it) },
                        onTimingChange = { meds[i] = meds[i].copy(timing = it) },
                        onDurationChange = { meds[i] = meds[i].copy(duration = it) },
                        onRemove = { meds.removeAt(i) },
                    )
                }
            }
        }

        CcCard(Modifier.fillMaxWidth()) {
            Text("Clinical note (optional)", style = MaterialTheme.typography.titleSmall, color = cc.muted)
            CcTextField(note, { note = it }, "Notes, follow-up instructions...", singleLine = false)
        }

        if (issued) {
            Text("Prescription issued!", color = cc.success, style = MaterialTheme.typography.bodyMedium)
        } else {
            CcButton(
                "Issue prescription",
                {
                    if (dx.isBlank()) { message = "Enter diagnosis first."; return@CcButton }
                    if (meds.isEmpty()) { message = "Add at least one medicine."; return@CcButton }
                    busy = true; message = null
                    vm.issuePrescription(
                        IssuePrescriptionRequest(
                            patientId = patientId ?: "",
                            dx = dx.trim(),
                            lines = meds.map { PrescriptionLine(it.name, it.generic, it.dose, it.timing, it.duration) },
                            clinicalNote = note.trim().ifBlank { null },
                        ),
                    ) { err ->
                        busy = false
                        if (err == null) { issued = true; message = null } else message = err
                    }
                },
                Modifier.fillMaxWidth(),
                enabled = !busy,
            )
        }

        message?.let { Text(it, color = cc.danger, style = MaterialTheme.typography.bodySmall) }
    }
}

@Composable
private fun DrugSuggestion(drug: Drug, onAdd: () -> Unit) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(drug.name, style = MaterialTheme.typography.bodyMedium, color = cc.heading, fontWeight = FontWeight.SemiBold)
                listOfNotNull(drug.generic, drug.strength, drug.form).joinToString(" · ")
                    .takeIf { it.isNotBlank() }
                    ?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.muted) }
            }
            CcButton("+Add", onAdd, size = CcButtonSize.SM, variant = CcButtonVariant.SOFT)
        }
    }
}

@Composable
private fun MedLineEditor(
    med: MedLine,
    onDoseChange: (String) -> Unit,
    onTimingChange: (String) -> Unit,
    onDurationChange: (String) -> Unit,
    onRemove: () -> Unit,
) {
    val cc = LocalCcColors.current
    Column(verticalArrangement = Arrangement.spacedBy(CcSpacing.xs)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text(med.name, style = MaterialTheme.typography.titleSmall, color = cc.heading, fontWeight = FontWeight.SemiBold)
            IconButton(onClick = onRemove) {
                Icon(Icons.Filled.Close, contentDescription = "Remove", tint = cc.muted)
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.xs)) {
            CcTextField(med.dose, onDoseChange, "Dose", modifier = Modifier.weight(1f))
            CcTextField(med.timing, onTimingChange, "Timing", modifier = Modifier.weight(1f))
            CcTextField(med.duration, onDurationChange, "Duration", modifier = Modifier.weight(1f))
        }
        HorizontalDivider()
    }
}
