package health.connectedcare.app.feature.auth

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import health.connectedcare.app.common.PhoneFormatter
import health.connectedcare.app.data.auth.AuthRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

data class ForgotUiState(
    val contact: String = "",
    val token: String = "",
    val password: String = "",
    val loading: Boolean = false,
    val error: String? = null,
    val done: Boolean = false,
    val info: String? = null,
)

@HiltViewModel
class ForgotViewModel @Inject constructor(
    private val repo: AuthRepository,
) : ViewModel() {

    private val _state = MutableStateFlow(ForgotUiState())
    val state: StateFlow<ForgotUiState> = _state.asStateFlow()

    fun onContact(v: String) = _state.update { it.copy(contact = v, error = null) }
    fun onToken(v: String) = _state.update { it.copy(token = v, error = null) }
    fun onPassword(v: String) = _state.update { it.copy(password = v, error = null) }

    fun requestReset() = launchLoading {
        val c = _state.value.contact.trim()
        val contact = if (PhoneFormatter.isEmail(c)) c.lowercase() else PhoneFormatter.normalizeBd(c)
        val err = repo.forgotPassword(contact)
        if (err == null) _state.update { it.copy(info = "If the account exists, a reset link has been sent.") }
        else _state.update { it.copy(error = err) }
    }

    fun submitReset() = launchLoading {
        if (_state.value.password.length < 6) {
            _state.update { it.copy(error = "Password must be at least 6 characters") }
            return@launchLoading
        }
        val err = repo.resetPassword(_state.value.token.trim(), _state.value.password)
        if (err == null) _state.update { it.copy(done = true, info = "Password reset. You can sign in now.") }
        else _state.update { it.copy(error = err) }
    }

    private fun launchLoading(block: suspend () -> Unit) {
        _state.update { it.copy(loading = true, error = null) }
        viewModelScope.launch {
            block()
            _state.update { it.copy(loading = false) }
        }
    }
}
