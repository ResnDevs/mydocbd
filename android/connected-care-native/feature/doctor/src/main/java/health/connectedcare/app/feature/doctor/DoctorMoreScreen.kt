package health.connectedcare.app.feature.doctor

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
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
import health.connectedcare.app.ui.AsyncContent

private val upcoming = listOf(
    "Prescribe", "Follow-ups", "Messages", "Analytics", "AI assistant",
    "Profile", "Settings", "Billing", "Assistants", "Chambers", "FAQ",
)

@Composable
fun DoctorMoreScreen(vm: DoctorViewModel, onLogout: () -> Unit, modifier: Modifier = Modifier) {
    val drugs by vm.drugs.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    var query by remember { mutableStateOf("") }

    Column(
        modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(CcSpacing.lg),
        verticalArrangement = Arrangement.spacedBy(CcSpacing.md),
    ) {
        Text("Drug search", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        CcTextField(query, { query = it; vm.searchDrugs(it) }, "Search medicines (name or generic)")
        when (val r = drugs) {
            null -> Text("Type at least 2 letters to search the drug database.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            else -> AsyncContent(r) { list ->
                if (list.isEmpty()) Text("No matches.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
                else LazyColumn(
                    verticalArrangement = Arrangement.spacedBy(CcSpacing.sm),
                    modifier = Modifier.heightIn(max = 360.dp),
                ) {
                    items(list, key = { it.id }) { DrugRow(it) }
                }
            }
        }

        Text("More tools", style = MaterialTheme.typography.titleMedium, color = cc.heading)
        CcCard(Modifier.fillMaxWidth()) {
            Column(verticalArrangement = Arrangement.spacedBy(CcSpacing.xs)) {
                upcoming.forEach {
                    Text("$it — coming in a later build", style = MaterialTheme.typography.bodyMedium, color = cc.muted)
                }
            }
        }

        CcButton("Sign out", onLogout, Modifier.fillMaxWidth(), variant = CcButtonVariant.GHOST)
    }
}

@Composable
private fun DrugRow(d: Drug) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Text(d.name, style = MaterialTheme.typography.titleMedium, color = cc.heading, fontWeight = FontWeight.SemiBold)
        Text(
            listOfNotNull(d.generic, d.strength, d.form, d.manufacturer).joinToString(" · "),
            style = MaterialTheme.typography.bodySmall,
            color = cc.muted,
        )
        d.priceBdt?.let { Text("৳ $it", style = MaterialTheme.typography.bodySmall, color = cc.text) }
    }
}
