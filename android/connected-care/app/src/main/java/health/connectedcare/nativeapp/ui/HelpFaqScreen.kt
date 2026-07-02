package health.connectedcare.nativeapp.ui

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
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
import health.connectedcare.nativeapp.designsystem.CcCard

private data class Faq(val q: String, val a: String)

private val DEFAULT_FAQS = listOf(
    Faq("How do I reach support?", "Email support@connectedcare.health or call your organization's help desk."),
    Faq("How is my data protected?", "Data is encrypted in transit and at rest. Access is role-scoped per portal."),
    Faq("Can I use the app offline?", "Viewing needs a connection. Actions sync when you're back online."),
    Faq("How do I switch theme?", "Open Settings → Appearance and pick Light, Dark, or System."),
    Faq("Who can see my prescriptions?", "Only you, your treating doctor, and authorised clinic staff."),
)

/** Shared Help & FAQ screen — static accordion, reusable by every portal. */
@Composable
fun HelpFaqScreen(faqs: List<Pair<String, String>>? = null) {
    val items = faqs?.map { Faq(it.first, it.second) } ?: DEFAULT_FAQS
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text(
            "Help & FAQ",
            style = MaterialTheme.typography.titleMedium,
            color = MaterialTheme.colorScheme.primary,
        )
        items.forEach { faq ->
            var open by remember { mutableStateOf(false) }
            CcCard(Modifier.fillMaxWidth().clickable { open = !open }) {
                Column(Modifier.animateContentSize()) {
                    Text(faq.q, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.onSurface)
                    if (open) Text(
                        faq.a,
                        color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f),
                        modifier = Modifier.padding(top = 6.dp),
                    )
                }
            }
        }
    }
}
