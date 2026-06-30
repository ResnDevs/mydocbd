package health.connectedcare.app.feature.auth

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import health.connectedcare.app.auth.AuthState
import health.connectedcare.app.common.PhoneFormatter
import health.connectedcare.app.data.auth.AuthOutcome
import health.connectedcare.app.data.auth.AuthRepository
import health.connectedcare.app.model.RegisterPatientRequest
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

enum class RegisterStep { CONTACT, OTP, DETAILS }

data class RegisterUiState(
    val step: RegisterStep = RegisterStep.CONTACT,
    val contact: String = "",
    val code: String = "",
    val signupToken: String? = null,
    val name: String = "",
    val password: String = "",
    val age: String = "",
    val sex: String = "M",
    val blood: String = "O+",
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

    fun onContact(v: String) = _state.update { it.copy(contact = v, error = null) }
    fun onCode(v: String) = _state.update { it.copy(code = v.filter { c -> c.isDigit() }.take(6), error = null) }
    fun onName(v: String) = _state.update { it.copy(name = v, error = null) }
    fun onPassword(v: String) = _state.update { it.copy(password = v, error = null) }
    fun onAge(v: String) = _state.update { it.copy(age = v.filter { c -> c.isDigit() }.take(3), error = null) }
    fun onSex(v: String) = _state.update { it.copy(sex = v) }
    fun onBlood(v: String) = _state.update { it.copy(blood = v) }

    private fun normalizedContact(): String {
        val c = _state.value.contact.trim()
        return if (PhoneFormatter.isEmail(c)) c.lowercase() else PhoneFormatter.normalizeBd(c)
    }

    fun sendOtp() = launchLoading {
        val err = repo.registerSendOtp(normalizedContact())
        if (err == null) _state.update { it.copy(step = RegisterStep.OTP, info = "Code sent") }
        else _state.update { it.copy(error = err) }
    }

    fun verifyOtp() = launchLoading {
        repo.registerVerifyOtp(normalizedContact(), _state.value.code)
            .onSuccess { token -> _state.update { it.copy(step = RegisterStep.DETAILS, signupToken = token, info = null) } }
            .onFailure { e -> _state.update { it.copy(error = e.message ?: "Verification failed") } }
    }

    fun submit() = launchLoading {
        val token = _state.value.signupToken ?: return@launchLoading
        val age = _state.value.age.toIntOrNull()
        if (age == null || age !in 1..120) {
            _state.update { it.copy(error = "Enter a valid age") }
            return@launchLoading
        }
        if (_state.value.name.trim().length < 2) {
            _state.update { it.copy(error = "Enter your name") }
            return@launchLoading
        }
        if (_state.value.password.length < 6) {
            _state.update { it.copy(error = "Password must be at least 6 characters") }
            return@launchLoading
        }
        val contact = normalizedContact()
        val isEmail = PhoneFormatter.isEmail(contact)
        val outcome = repo.registerPatient(
            RegisterPatientRequest(
                signupToken = token,
                name = _state.value.name.trim(),
                password = _state.value.password,
                age = age,
                sex = _state.value.sex,
                blood = _state.value.blood,
                email = if (isEmail) contact else null,
                phone = if (!isEmail) contact else null,
            ),
        )
        when (outcome) {
            is AuthOutcome.Success -> authState.set(outcome.session)
            is AuthOutcome.Error -> _state.update { it.copy(error = outcome.message) }
            else -> _state.update { it.copy(error = "Unexpected response") }
        }
    }

    private fun launchLoading(block: suspend () -> Unit) {
        _state.update { it.copy(loading = true, error = null) }
        viewModelScope.launch {
            block()
            _state.update { it.copy(loading = false) }
        }
    }
}
