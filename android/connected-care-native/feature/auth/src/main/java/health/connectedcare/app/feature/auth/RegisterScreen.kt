package health.connectedcare.app.feature.auth

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import health.connectedcare.app.designsystem.component.CcButton
import health.connectedcare.app.designsystem.component.CcButtonVariant
import health.connectedcare.app.designsystem.component.CcCard
import health.connectedcare.app.designsystem.component.CcTextField
import health.connectedcare.app.designsystem.theme.CcShape
import health.connectedcare.app.designsystem.theme.CcSpacing
import health.connectedcare.app.designsystem.theme.LocalCcColors

private val bloodGroups = listOf("A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-")

@Composable
fun RegisterScreen(
    onBackToLogin: () -> Unit,
    modifier: Modifier = Modifier,
    vm: RegisterViewModel = hiltViewModel(),
) {
    val s by vm.state.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current

    Column(
        modifier = modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(CcSpacing.xl),
        verticalArrangement = Arrangement.spacedBy(CcSpacing.md),
    ) {
        Text("Create your account", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        Text("Patient registration", style = MaterialTheme.typography.bodyMedium, color = cc.muted)

        CcCard {
            Column(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                when (s.step) {
                    RegisterStep.CONTACT -> {
                        CcTextField(s.contact, vm::onContact, "Mobile or email", keyboardType = KeyboardType.Email)
                        CcButton("Send verification code", { vm.sendOtp() }, Modifier.fillMaxWidth(), enabled = !s.loading)
                    }
                    RegisterStep.OTP -> {
                        CcTextField(s.code, vm::onCode, "6-digit code", keyboardType = KeyboardType.NumberPassword)
                        CcButton("Verify", { vm.verifyOtp() }, Modifier.fillMaxWidth(), enabled = !s.loading && s.code.length == 6)
                    }
                    RegisterStep.DETAILS -> Details(s, vm)
                }

                if (s.error != null) {
                    Text(s.error!!, color = cc.danger, style = MaterialTheme.typography.bodySmall)
                } else if (s.info != null) {
                    Text(s.info!!, color = cc.muted, style = MaterialTheme.typography.bodySmall)
                }
                if (s.loading) {
                    CircularProgressIndicator(modifier = Modifier.align(Alignment.CenterHorizontally))
                }
            }
        }

        TextButton(onClick = onBackToLogin, modifier = Modifier.align(Alignment.CenterHorizontally)) {
            Text("Already have an account? Sign in")
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun Details(s: RegisterUiState, vm: RegisterViewModel) {
    CcTextField(s.name, vm::onName, "Full name")
    CcTextField(s.password, vm::onPassword, "Password", isPassword = true)
    Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        CcTextField(s.age, vm::onAge, "Age", keyboardType = KeyboardType.Number, modifier = Modifier.weight(1f))
    }
    Text("Sex", style = MaterialTheme.typography.bodySmall, color = LocalCcColors.current.muted)
    Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        CcButton("Male", { vm.onSex("M") }, Modifier.weight(1f), variant = if (s.sex == "M") CcButtonVariant.PRIMARY else CcButtonVariant.GHOST)
        CcButton("Female", { vm.onSex("F") }, Modifier.weight(1f), variant = if (s.sex == "F") CcButtonVariant.PRIMARY else CcButtonVariant.GHOST)
    }

    var expanded by remember { mutableStateOf(false) }
    ExposedDropdownMenuBox(expanded = expanded, onExpandedChange = { expanded = it }) {
        OutlinedTextField(
            value = s.blood,
            onValueChange = {},
            readOnly = true,
            label = { Text("Blood group") },
            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded) },
            shape = CcShape.input,
            modifier = Modifier.fillMaxWidth().menuAnchor(),
        )
        ExposedDropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            bloodGroups.forEach { g ->
                DropdownMenuItem(text = { Text(g) }, onClick = { vm.onBlood(g); expanded = false })
            }
        }
    }

    CcButton("Create account", { vm.submit() }, Modifier.fillMaxWidth(), enabled = !s.loading)
}
