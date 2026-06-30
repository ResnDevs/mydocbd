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

@Composable
fun DoctorMoreScreen(
    vm: DoctorViewModel,
    onLogout: () -> Unit,
    onNav: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val drugs by vm.drugs.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    var query by remember { mutableStateOf("") }

    Column(
        modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(CcSpacing.lg),
        verticalArrangement = Arrangement.spacedBy(CcSpacing.md),
    ) {
        Text("More", style = MaterialTheme.typography.headlineLarge, color = cc.heading)

        // Drug search section
        Text("Drug search", style = MaterialTheme.typography.titleMedium, color = cc.heading)
        CcTextField(query, { query = it; vm.searchDrugs(it) }, "Search medicines (name or generic)")
        when (val r = drugs) {
            null -> Text("Type at least 2 letters to search.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            else -> AsyncContent(r) { list ->
                if (list.isEmpty()) Text("No matches.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
                else LazyColumn(
                    verticalArrangement = Arrangement.spacedBy(CcSpacing.sm),
                    modifier = Modifier.heightIn(max = 300.dp),
                ) {
                    items(list, key = { it.id }) { DrugRow(it) }
                }
            }
        }

        // Feature navigation cards
        Text("Tools", style = MaterialTheme.typography.titleMedium, color = cc.heading)
        val items = listOf(
            Triple("aichat", "AI assistant", "Ask a clinical question"),
            Triple("chambers", "Chambers", "Manage your clinic chambers"),
            Triple("followups", "Follow-ups", "Patients due for follow-up"),
            Triple("analytics", "Analytics", "Prescription & revenue stats"),
            Triple("assistants", "Assistants", "Your front-desk assistants"),
            Triple("messages", "Messages", "Inbox & patient messages"),
            Triple("profile", "Profile", "View & edit your profile"),
            Triple("billing", "Billing", "Subscription & payment history"),
            Triple("settings", "Settings", "Change password & preferences"),
            Triple("faq", "FAQ", "Frequently asked questions"),
            Triple("prescribe", "Prescribe (walk-in)", "Issue a prescription now"),
        )
        Column(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
            items.forEach { (route, title, desc) ->
                FeatureCard(title, desc) { onNav(route) }
            }
        }

        CcButton("Sign out", onLogout, Modifier.fillMaxWidth(), variant = CcButtonVariant.GHOST)
    }
}

@Composable
private fun FeatureCard(title: String, desc: String, onClick: () -> Unit) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Column(Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.titleSmall, color = cc.heading, fontWeight = FontWeight.SemiBold)
                Text(desc, style = MaterialTheme.typography.bodySmall, color = cc.muted)
            }
            CcButton("Open", onClick, size = CcButtonSize.SM, variant = CcButtonVariant.GHOST)
        }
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
