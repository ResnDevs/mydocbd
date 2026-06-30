package health.connectedcare.app.feature.auth

import androidx.compose.foundation.BorderStroke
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
import androidx.compose.material3.OutlinedButton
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import health.connectedcare.app.designsystem.component.CcBrandHeader
import health.connectedcare.app.designsystem.component.CcButton
import health.connectedcare.app.designsystem.component.CcButtonVariant
import health.connectedcare.app.designsystem.component.CcCard
import health.connectedcare.app.designsystem.component.CcStepper
import health.connectedcare.app.designsystem.component.CcTextField
import health.connectedcare.app.designsystem.theme.CcShape
import health.connectedcare.app.designsystem.theme.CcSpacing
import health.connectedcare.app.designsystem.theme.LocalCcColors
import health.connectedcare.app.designsystem.theme.LocalPortalAccent

private val bloodGroups = listOf("A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-")

@Composable
fun RegisterScreen(
    onBackToLogin: () -> Unit,
    onBloodSupport: () -> Unit,
    modifier: Modifier = Modifier,
    vm: RegisterViewModel = hiltViewModel(),
) {
    val s by vm.state.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current

    Column(
        modifier = modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(CcSpacing.xl),
        verticalArrangement = Arrangement.spacedBy(CcSpacing.md),
    ) {
        CcBrandHeader()
        val stepIndex = when (s.step) {
            RegisterStep.ROLE -> 1
            RegisterStep.CONTACT -> 2
            RegisterStep.OTP -> 3
            RegisterStep.DETAILS -> 4
        }
        CcStepper(current = stepIndex, total = 4)
        if (s.step != RegisterStep.ROLE) {
            TextButton(onClick = vm::back) { Text("← Back") }
        }
        Text(stepTitle(s.step), style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        Text(stepSubtitle(s.step, s.role), style = MaterialTheme.typography.bodyMedium, color = cc.muted)

        CcCard {
            Column(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                when (s.step) {
                    RegisterStep.ROLE -> RoleStep(s, vm)
                    RegisterStep.CONTACT -> {
                        CcTextField(s.contact, vm::onContact, "Mobile or email", keyboardType = KeyboardType.Email)
                        CcButton("Send verification code", { vm.sendOtp() }, Modifier.fillMaxWidth(), enabled = !s.loading)
                    }
                    RegisterStep.OTP -> {
                        CcTextField(s.code, vm::onCode, "6-digit code", keyboardType = KeyboardType.NumberPassword)
                        CcButton("Verify", { vm.verifyOtp() }, Modifier.fillMaxWidth(), enabled = !s.loading && s.code.length == 6)
                    }
                    RegisterStep.DETAILS -> if (s.role == RegisterRole.PATIENT) PatientDetails(s, vm) else DoctorDetails(s, vm)
                }

                if (s.error != null) Text(s.error!!, color = cc.danger, style = MaterialTheme.typography.bodySmall)
                else if (s.info != null) Text(s.info!!, color = cc.muted, style = MaterialTheme.typography.bodySmall)
                if (s.loading) CircularProgressIndicator(modifier = Modifier.align(Alignment.CenterHorizontally))
            }
        }

        TextButton(onClick = onBackToLogin, modifier = Modifier.align(Alignment.CenterHorizontally)) {
            Text("Already have an account? Sign in")
        }
        EmergencyBlood(onBloodSupport)
    }
}

private fun stepTitle(step: RegisterStep) = when (step) {
    RegisterStep.ROLE -> "Create account"
    RegisterStep.CONTACT -> "Mobile or email"
    RegisterStep.OTP -> "Enter code"
    RegisterStep.DETAILS -> "Your details"
}

private fun stepSubtitle(step: RegisterStep, role: RegisterRole) = when (step) {
    RegisterStep.ROLE -> "What best describes you?"
    RegisterStep.CONTACT -> "We'll send a verification code."
    RegisterStep.OTP -> "Enter the 6-digit code we sent."
    RegisterStep.DETAILS -> if (role == RegisterRole.PATIENT) "Almost done — set up your profile." else "Set up your clinic profile."
}

@Composable
private fun RoleStep(s: RegisterUiState, vm: RegisterViewModel) {
    RoleCard("Patient", "Manage your appointments, medicines and records", s.role == RegisterRole.PATIENT) {
        vm.setRole(RegisterRole.PATIENT)
    }
    RoleCard("Doctor / Clinic", "Run your chamber, queue and prescriptions", s.role == RegisterRole.DOCTOR) {
        vm.setRole(RegisterRole.DOCTOR)
    }
    Text(
        "Clinic assistants must use an invite link from their doctor — not public signup.",
        style = MaterialTheme.typography.bodySmall,
        color = LocalCcColors.current.muted,
    )
    CcButton("Continue", vm::goToContact, Modifier.fillMaxWidth())
}

@Composable
private fun RoleCard(title: String, body: String, selected: Boolean, onClick: () -> Unit) {
    val cc = LocalCcColors.current
    val accent = LocalPortalAccent.current
    OutlinedButton(
        onClick = onClick,
        modifier = Modifier.fillMaxWidth(),
        shape = CcShape.card,
        border = BorderStroke(if (selected) 2.dp else 1.dp, if (selected) accent.primary else cc.border),
    ) {
        Column(Modifier.fillMaxWidth().padding(vertical = 4.dp), horizontalAlignment = Alignment.Start) {
            Text(title, style = MaterialTheme.typography.titleMedium, color = if (selected) accent.primary else cc.heading, fontWeight = FontWeight.SemiBold)
            Text(body, style = MaterialTheme.typography.bodySmall, color = cc.muted)
        }
    }
}

@Composable
private fun PatientDetails(s: RegisterUiState, vm: RegisterViewModel) {
    CcTextField(s.name, vm::onName, "Full name")
    CcTextField(s.password, vm::onPassword, "Password", isPassword = true)
    CcTextField(s.age, vm::onAge, "Age", keyboardType = KeyboardType.Number)
    SexRow(s.sex, vm::onSex)
    BloodPicker(s.blood, vm::onBlood)
    CcButton("Create account", { vm.submit() }, Modifier.fillMaxWidth(), enabled = !s.loading)
}

@Composable
private fun DoctorDetails(s: RegisterUiState, vm: RegisterViewModel) {
    CcTextField(s.name, vm::onName, "Full name")
    CcTextField(s.email, vm::onEmail, "Email (required)", keyboardType = KeyboardType.Email)
    CcTextField(s.clinicName, vm::onClinic, "Clinic / organization name")
    CcTextField(s.specialty, vm::onSpecialty, "Specialty")
    CcTextField(s.bmdc, vm::onBmdc, "BMDC registration")
    CcTextField(s.password, vm::onPassword, "Password", isPassword = true)
    CcButton("Create account", { vm.submit() }, Modifier.fillMaxWidth(), enabled = !s.loading)
}

@Composable
private fun SexRow(sex: String, onSex: (String) -> Unit) {
    Text("Sex", style = MaterialTheme.typography.bodySmall, color = LocalCcColors.current.muted)
    Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        CcButton("Male", { onSex("M") }, Modifier.weight(1f), variant = if (sex == "M") CcButtonVariant.PRIMARY else CcButtonVariant.GHOST)
        CcButton("Female", { onSex("F") }, Modifier.weight(1f), variant = if (sex == "F") CcButtonVariant.PRIMARY else CcButtonVariant.GHOST)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun BloodPicker(blood: String, onPick: (String) -> Unit) {
    var expanded by remember { mutableStateOf(false) }
    ExposedDropdownMenuBox(expanded = expanded, onExpandedChange = { expanded = it }) {
        OutlinedTextField(
            value = blood, onValueChange = {}, readOnly = true, label = { Text("Blood group") },
            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded) },
            shape = CcShape.input, modifier = Modifier.fillMaxWidth().menuAnchor(),
        )
        ExposedDropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            bloodGroups.forEach { g -> DropdownMenuItem(text = { Text(g) }, onClick = { onPick(g); expanded = false }) }
        }
    }
}

@Composable
private fun EmergencyBlood(onBloodSupport: () -> Unit) {
    val cc = LocalCcColors.current
    Text("EMERGENCY BLOOD SUPPORT", style = MaterialTheme.typography.labelSmall, color = cc.muted)
    CcButton("Need blood? Knock us", onBloodSupport, Modifier.fillMaxWidth(), variant = CcButtonVariant.DANGER)
    CcButton("Blood support overview", onBloodSupport, Modifier.fillMaxWidth(), variant = CcButtonVariant.GHOST)
}
