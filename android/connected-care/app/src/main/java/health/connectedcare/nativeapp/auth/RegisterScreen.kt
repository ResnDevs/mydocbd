package health.connectedcare.nativeapp.auth

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import health.connectedcare.nativeapp.designsystem.CcColor
import health.connectedcare.nativeapp.model.RegisterDoctorRequest
import health.connectedcare.nativeapp.model.RegisterPatientRequest
import health.connectedcare.nativeapp.network.AuthRepository
import health.connectedcare.nativeapp.network.AuthResult
import kotlinx.coroutines.launch

private enum class RegisterStep { ROLE, CONTACT, OTP, PROFILE }

@Composable
fun RegisterScreen(authRepository: AuthRepository, onRegistered: () -> Unit) {
    var step by rememberSaveable { mutableStateOf(RegisterStep.ROLE) }
    var isDoctor by rememberSaveable { mutableStateOf(false) }
    var contact by rememberSaveable { mutableStateOf("") }
    var otp by rememberSaveable { mutableStateOf("") }
    var signupToken by rememberSaveable { mutableStateOf<String?>(null) }
    var loading by rememberSaveable { mutableStateOf(false) }
    var error by rememberSaveable { mutableStateOf<String?>(null) }

    var name by rememberSaveable { mutableStateOf("") }
    var email by rememberSaveable { mutableStateOf("") }
    var phone by rememberSaveable { mutableStateOf("") }
    var password by rememberSaveable { mutableStateOf("") }
    var clinicName by rememberSaveable { mutableStateOf("") }
    var specialty by rememberSaveable { mutableStateOf("") }
    var bmdc by rememberSaveable { mutableStateOf("") }
    var age by rememberSaveable { mutableStateOf("") }
    var sex by rememberSaveable { mutableStateOf("M") }
    var blood by rememberSaveable { mutableStateOf("O+") }
    // Web-parity fields
    var confirmPassword by rememberSaveable { mutableStateOf("") }
    var showPassword by rememberSaveable { mutableStateOf(false) }
    var district by rememberSaveable { mutableStateOf("") }
    var area by rememberSaveable { mutableStateOf("") }
    var isBloodDonor by rememberSaveable { mutableStateOf(false) }
    var acceptedTerms by rememberSaveable { mutableStateOf(false) }

    val scope = rememberCoroutineScope()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(24.dp),
    ) {
        Text("Create an account", color = MaterialTheme.colorScheme.primary, fontSize = 28.sp, fontWeight = FontWeight.Bold)

        when (step) {
            RegisterStep.ROLE -> {
                Row(modifier = Modifier.padding(top = 16.dp)) {
                    FilterChip(selected = !isDoctor, onClick = { isDoctor = false }, label = { Text("Patient") })
                    Spacer(modifier = Modifier.width(12.dp))
                    FilterChip(selected = isDoctor, onClick = { isDoctor = true }, label = { Text("Doctor") })
                }
                Button(onClick = { step = RegisterStep.CONTACT }, modifier = Modifier.fillMaxWidth().padding(top = 20.dp)) {
                    Text("Continue")
                }
            }
            RegisterStep.CONTACT -> {
                OutlinedTextField(
                    value = contact,
                    onValueChange = { contact = it },
                    label = { Text("Phone or email") },
                    modifier = Modifier.fillMaxWidth().padding(top = 16.dp),
                )
                Button(
                    onClick = {
                        loading = true
                        error = null
                        scope.launch {
                            when (val result = authRepository.registerSendOtp(contact)) {
                                is AuthResult.Success -> step = RegisterStep.OTP
                                is AuthResult.Error -> error = result.message
                                else -> error = "Unexpected response"
                            }
                            loading = false
                        }
                    },
                    enabled = !loading && contact.isNotBlank(),
                    modifier = Modifier.fillMaxWidth().padding(top = 20.dp),
                ) { Text("Send code") }
            }
            RegisterStep.OTP -> {
                OutlinedTextField(
                    value = otp,
                    onValueChange = { otp = it },
                    label = { Text("6-digit code") },
                    modifier = Modifier.fillMaxWidth().padding(top = 16.dp),
                )
                Button(
                    onClick = {
                        loading = true
                        error = null
                        scope.launch {
                            when (val result = authRepository.registerVerifyOtp(contact, otp)) {
                                is AuthResult.Success -> {
                                    signupToken = result.data.signupToken
                                    step = RegisterStep.PROFILE
                                }
                                is AuthResult.Error -> error = result.message
                                else -> error = "Unexpected response"
                            }
                            loading = false
                        }
                    },
                    enabled = !loading && otp.length == 6,
                    modifier = Modifier.fillMaxWidth().padding(top = 20.dp),
                ) { Text("Verify") }
            }
            RegisterStep.PROFILE -> {
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Full name") }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
                OutlinedTextField(value = phone, onValueChange = { phone = it }, label = { Text("Phone (01XXXXXXXXX)") }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
                OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Email (optional)") }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
                OutlinedTextField(
                    value = password, onValueChange = { password = it }, label = { Text("Password") },
                    visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                    trailingIcon = {
                        TextButton(onClick = { showPassword = !showPassword }) { Text(if (showPassword) "Hide" else "Show") }
                    },
                    modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                )
                OutlinedTextField(
                    value = confirmPassword, onValueChange = { confirmPassword = it }, label = { Text("Confirm password") },
                    visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                    isError = confirmPassword.isNotEmpty() && confirmPassword != password,
                    modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                )
                if (isDoctor) {
                    OutlinedTextField(value = clinicName, onValueChange = { clinicName = it }, label = { Text("Clinic name") }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
                    OutlinedTextField(value = specialty, onValueChange = { specialty = it }, label = { Text("Specialty") }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
                    OutlinedTextField(value = bmdc, onValueChange = { bmdc = it }, label = { Text("BMDC registration number") }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
                    OutlinedTextField(value = blood, onValueChange = { blood = it }, label = { Text("Blood group") }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
                } else {
                    OutlinedTextField(value = age, onValueChange = { age = it }, label = { Text("Age") }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
                    OutlinedTextField(value = sex, onValueChange = { sex = it }, label = { Text("Sex (M/F)") }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
                    OutlinedTextField(value = blood, onValueChange = { blood = it }, label = { Text("Blood group") }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
                }
                OutlinedTextField(value = district, onValueChange = { district = it }, label = { Text("District") }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
                OutlinedTextField(value = area, onValueChange = { area = it }, label = { Text("Area") }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(top = 8.dp)) {
                    Checkbox(checked = isBloodDonor, onCheckedChange = { isBloodDonor = it })
                    Text("I want to be a blood donor")
                }
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                    Checkbox(checked = acceptedTerms, onCheckedChange = { acceptedTerms = it })
                    Text("I accept the terms & privacy policy")
                }
                Button(
                    onClick = {
                        val token = signupToken ?: return@Button
                        loading = true
                        error = null
                        scope.launch {
                            val result = if (isDoctor) {
                                authRepository.registerDoctor(
                                    RegisterDoctorRequest(
                                        signupToken = token, name = name, email = email.ifBlank { null },
                                        phone = phone.ifBlank { null }, password = password,
                                        clinicName = clinicName, specialty = specialty, bmdc = bmdc,
                                        blood = blood.ifBlank { null }, district = district.ifBlank { null },
                                        area = area.ifBlank { null }, isBloodDonor = isBloodDonor,
                                    ),
                                )
                            } else {
                                authRepository.registerPatient(
                                    RegisterPatientRequest(
                                        signupToken = token, name = name, email = email.ifBlank { null },
                                        phone = phone.ifBlank { null }, password = password,
                                        age = age.toIntOrNull() ?: 0, sex = sex, blood = blood,
                                        district = district.ifBlank { null }, area = area.ifBlank { null },
                                        isBloodDonor = isBloodDonor,
                                    ),
                                )
                            }
                            when (result) {
                                is AuthResult.Success -> onRegistered()
                                is AuthResult.Error -> error = result.message
                                else -> error = "Unexpected response"
                            }
                            loading = false
                        }
                    },
                    enabled = !loading && name.isNotBlank() && password.isNotBlank() &&
                        password == confirmPassword && acceptedTerms,
                    modifier = Modifier.fillMaxWidth().padding(top = 20.dp),
                ) { Text("Create account") }
                if (confirmPassword.isNotEmpty() && confirmPassword != password) {
                    Text("Passwords do not match", color = CcColor.ErrorRed, modifier = Modifier.padding(top = 4.dp))
                }
            }
        }

        if (loading) {
            CircularProgressIndicator(modifier = Modifier.padding(top = 16.dp))
        }
        error?.let { Text(it, color = CcColor.ErrorRed, modifier = Modifier.padding(top = 12.dp)) }
    }
}
