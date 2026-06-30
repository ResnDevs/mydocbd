package health.connectedcare.app.feature.patient

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import health.connectedcare.app.designsystem.component.CcButton
import health.connectedcare.app.designsystem.component.CcButtonVariant
import health.connectedcare.app.designsystem.component.CcCard
import health.connectedcare.app.designsystem.theme.CcSpacing
import health.connectedcare.app.designsystem.theme.LocalCcColors
import health.connectedcare.app.model.PatientProfile
import health.connectedcare.app.ui.AsyncContent

@Composable
fun ProfileScreen(vm: PatientViewModel, onLogout: () -> Unit, modifier: Modifier = Modifier) {
    val profile by vm.profile.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    Column(
        modifier = modifier.fillMaxSize().padding(CcSpacing.lg),
        verticalArrangement = Arrangement.spacedBy(CcSpacing.md),
    ) {
        Text("Profile", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(profile, onRetry = vm::refreshAll) { p ->
            CcCard(Modifier.fillMaxWidth()) {
                Column(verticalArrangement = Arrangement.spacedBy(CcSpacing.xs)) {
                    Row2("Name", p.name)
                    p.phone?.let { Row2("Phone", it) }
                    p.blood?.let { Row2("Blood group", it) }
                    p.age?.let { Row2("Age", it.toString()) }
                    p.sex?.let { Row2("Sex", if (it == "M") "Male" else if (it == "F") "Female" else it) }
                    listOfNotNull(p.area, p.district).takeIf { it.isNotEmpty() }?.let { Row2("Location", it.joinToString(", ")) }
                    if (p.isBloodDonor) Row2("Blood donor", "Yes · ${p.donationCount} donation(s)")
                }
            }
        }
        CcButton("Sign out", onLogout, Modifier.fillMaxWidth(), variant = CcButtonVariant.GHOST)
    }
}

@Composable
private fun Row2(label: String, value: String) {
    val cc = LocalCcColors.current
    Column {
        Text(label, style = MaterialTheme.typography.bodySmall, color = cc.muted)
        Text(value, style = MaterialTheme.typography.bodyMedium, color = cc.text)
    }
}
