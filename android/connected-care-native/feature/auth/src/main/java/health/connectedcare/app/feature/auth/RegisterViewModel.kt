package health.connectedcare.app.feature.auth

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import health.connectedcare.app.auth.AuthState
import health.connectedcare.app.common.PhoneFormatter
import health.connectedcare.app.data.auth.AuthOutcome
import health.connectedcare.app.data.auth.AuthRepository
import health.connectedcare.app.model.RegisterDoctorRequest
import health.connectedcare.app.model.RegisterPatientRequest
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

enum class RegisterRole { PATIENT, DOCTOR }
enum class RegisterStep { ROLE, CONTACT, OTP, DETAILS }

data class RegisterUiState(
    val step: RegisterStep = RegisterStep.ROLE,
    val role: RegisterRole = RegisterRole.PATIENT,
    val contact: String = "",
    val code: String = "",
    val signupToken: String? = null,
    // shared
    val name: String = "",
    val password: String = "",
    // patient
    val age: String = "",
    val sex: String = "M",
    val blood: String = "O+",
    // doctor
    val email: String = "",
    val clinicName: String = "",
    val specialty: String = "",
    val bmdc: String = "",
    val loading: Boolean = false,
    val error: String? = null,
    val info: String? = null,
)

@HiltViewModel
class RegisterViewModel @Inject constructor(
    private val repo: AuthRepository,
    private val authState: AuthState,
) : ViewModel() {

    private val _state = MutableStateFlow(RegisterUiState())
    val state: StateFlow<RegisterUiState> = _state.asStateFlow()

    fun setRole(role: RegisterRole) = _state.update { it.copy(role = role) }
    fun goToContact() = _state.update { it.copy(step = RegisterStep.CONTACT, error = null) }
    fun back() = _state.update {
        it.copy(
            step = when (it.step) {
                RegisterStep.DETAILS -> RegisterStep.OTP
                RegisterStep.OTP -> RegisterStep.CONTACT
                RegisterStep.CONTACT -> RegisterStep.ROLE
                RegisterStep.ROLE -> RegisterStep.ROLE
            },
            error = null,
        )
    }

    fun onContact(v: String) = _state.update { it.copy(contact = v, error = null) }
    fun onCode(v: String) = _state.update { it.copy(code = v.filter { c -> c.isDigit() }.take(6), error = null) }
    fun onName(v: String) = _state.update { it.copy(name = v, error = null) }
    fun onPassword(v: String) = _state.update { it.copy(password = v, error = null) }
    fun onAge(v: String) = _state.update { it.copy(age = v.filter { c -> c.isDigit() }.take(3), error = null) }
    fun onSex(v: String) = _state.update { it.copy(sex = v) }
    fun onBlood(v: String) = _state.update { it.copy(blood = v) }
    fun onEmail(v: String) = _state.update { it.copy(email = v, error = null) }
    fun onClinic(v: String) = _state.update { it.copy(clinicName = v, error = null) }
    fun onSpecialty(v: String) = _state.update { it.copy(specialty = v, error = null) }
    fun onBmdc(v: String) = _state.update { it.copy(bmdc = v, error = null) }

    private fun normalizedContact(): String = PhoneFormatter.normalize(_state.value.contact)

    fun sendOtp() = launchLoading {
        val r = repo.registerSendOtp(normalizedContact())
        if (r.ok) {
            _state.update {
                it.copy(
                    step = RegisterStep.OTP,
                    info = r.debugOtp?.let { c -> "Demo mode — your code: $c" } ?: "Code sent to your mobile.",
                    code = r.debugOtp ?: "",
                )
            }
        } else {
            _state.update { it.copy(error = r.error) }
        }
    }

    fun verifyOtp() = launchLoading {
        repo.registerVerifyOtp(normalizedContact(), _state.value.code)
            .onSuccess { token ->
                _state.update {
                    val email = if (PhoneFormatter.isEmail(it.contact)) normalizedContact() else it.email
                    it.copy(step = RegisterStep.DETAILS, signupToken = token, email = email, info = null)
                }
            }
            .onFailure { e -> _state.update { it.copy(error = e.message ?: "Verification failed") } }
    }

    fun submit() {
        if (_state.value.role == RegisterRole.PATIENT) submitPatient() else submitDoctor()
    }

    private fun submitPatient() = launchLoading {
        val s = _state.value
        val token = s.signupToken ?: return@launchLoading
        val age = s.age.toIntOrNull()
        when {
            s.name.trim().length < 2 -> fail("Enter your name")
            age == null || age !in 1..120 -> fail("Enter a valid age")
            s.password.length < 6 -> fail("Password must be at least 6 characters")
            else -> {
                val contact = normalizedContact()
                val isEmail = PhoneFormatter.isEmail(contact)
                finish(
                    repo.registerPatient(
                        RegisterPatientRequest(
                            signupToken = token,
                            name = s.name.trim(),
                            password = s.password,
                            age = age,
                            sex = s.sex,
                            blood = s.blood,
                            email = if (isEmail) contact else null,
                            phone = if (!isEmail) contact else null,
                        ),
                    ),
                )
            }
        }
    }

    private fun submitDoctor() = launchLoading {
        val s = _state.value
        val token = s.signupToken ?: return@launchLoading
        val contact = normalizedContact()
        val isEmail = PhoneFormatter.isEmail(contact)
        val email = if (isEmail) contact else s.email.trim().lowercase()
        when {
            s.name.trim().length < 2 -> fail("Enter your name")
            !PhoneFormatter.isEmail(email) -> fail("Enter a valid email")
            s.clinicName.trim().length < 2 -> fail("Enter your clinic / organization name")
            s.specialty.trim().length < 2 -> fail("Enter your specialty")
            s.bmdc.trim().isEmpty() -> fail("BMDC registration is required")
            s.password.length < 6 -> fail("Password must be at least 6 characters")
            else -> finish(
                repo.registerDoctor(
                    RegisterDoctorRequest(
                        signupToken = token,
                        name = s.name.trim(),
                        email = email,
                        password = s.password,
                        clinicName = s.clinicName.trim(),
                        specialty = s.specialty.trim(),
                        bmdc = s.bmdc.trim(),
                        phone = if (!isEmail) contact else null,
                    ),
                ),
            )
        }
    }

    private fun finish(outcome: AuthOutcome) {
        when (outcome) {
            is AuthOutcome.Success -> authState.set(outcome.session)
            is AuthOutcome.Error -> _state.update { it.copy(error = outcome.message) }
            else -> _state.update { it.copy(error = "Unexpected response") }
        }
    }

    private fun fail(msg: String) = _state.update { it.copy(error = msg) }

    private fun launchLoading(block: suspend () -> Unit) {
        _state.update { it.copy(loading = true, error = null) }
        viewModelScope.launch {
            block()
            _state.update { it.copy(loading = false) }
        }
    }
}
