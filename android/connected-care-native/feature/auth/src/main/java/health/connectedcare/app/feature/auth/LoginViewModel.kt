package health.connectedcare.app.feature.auth

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import health.connectedcare.app.auth.AuthState
import health.connectedcare.app.common.PhoneFormatter
import health.connectedcare.app.data.auth.AuthOutcome
import health.connectedcare.app.data.auth.AuthRepository
import health.connectedcare.app.model.AccountSummary
import health.connectedcare.app.model.UserRole
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

enum class LoginMode { PASSWORD, OTP }
enum class LoginStep { CREDENTIALS, OTP_SENT, TWO_FACTOR, PICK_ACCOUNT }

data class LoginUiState(
    val contact: String = "",
    val password: String = "",
    val code: String = "",
    val mode: LoginMode = LoginMode.PASSWORD,
    val step: LoginStep = LoginStep.CREDENTIALS,
    val accounts: List<AccountSummary> = emptyList(),
    val challengeToken: String? = null,
    val loading: Boolean = false,
    val error: String? = null,
    val info: String? = null,
    val pnvEnabled: Boolean = false,
)

@HiltViewModel
class LoginViewModel @Inject constructor(
    private val repo: AuthRepository,
    private val authState: AuthState,
) : ViewModel() {

    private val _state = MutableStateFlow(LoginUiState())
    val state: StateFlow<LoginUiState> = _state.asStateFlow()

    init {
        viewModelScope.launch {
            val st = repo.pnvStatus()
            _state.update { it.copy(pnvEnabled = st?.enabled == true) }
        }
    }

    /** Completes a native carrier verification: [token] from FirebasePnv, null = unsupported → use OTP. */
    fun pnvLogin(token: String?) = launchLoading {
        if (token.isNullOrBlank()) {
            _state.update { it.copy(error = "Carrier verification unavailable on this device. Use SMS code instead.") }
            return@launchLoading
        }
        handle(repo.loginWithPnv(token))
    }

    fun onContact(v: String) = _state.update { it.copy(contact = v, error = null) }
    fun onPassword(v: String) = _state.update { it.copy(password = v, error = null) }
    fun onCode(v: String) = _state.update { it.copy(code = v.filter { c -> c.isDigit() }.take(6), error = null) }

    fun setMode(mode: LoginMode) = _state.update {
        it.copy(mode = mode, step = LoginStep.CREDENTIALS, error = null, info = null, code = "")
    }

    private fun normalizedContact(): String = PhoneFormatter.normalize(_state.value.contact)

    fun submitPassword(userId: String? = null) = launchLoading {
        handle(repo.loginWithPassword(normalizedContact(), _state.value.password, userId = userId))
    }

    fun sendOtp() = launchLoading {
        val r = repo.sendOtp(normalizedContact())
        if (r.ok) {
            _state.update {
                it.copy(
                    step = LoginStep.OTP_SENT,
                    info = r.debugOtp?.let { c -> "Demo mode — your code: $c" } ?: "Code sent to your mobile.",
                    code = r.debugOtp ?: "",
                )
            }
        } else {
            _state.update { it.copy(error = r.error) }
        }
    }

    fun verifyOtp(userId: String? = null) = launchLoading {
        handle(repo.verifyOtp(normalizedContact(), _state.value.code, userId = userId))
    }

    fun submitTwoFactor() = launchLoading {
        val token = _state.value.challengeToken ?: return@launchLoading
        handle(repo.completeTwoFactor(token, _state.value.code))
    }

    fun pickAccount(account: AccountSummary) {
        if (_state.value.mode == LoginMode.PASSWORD) submitPassword(userId = account.userId)
        else verifyOtp(userId = account.userId)
    }

    fun dismissError() = _state.update { it.copy(error = null) }

    private fun handle(outcome: AuthOutcome) {
        when (outcome) {
            is AuthOutcome.Success -> authState.set(outcome.session) // RootNavHost switches to the portal
            is AuthOutcome.TwoFactor -> _state.update {
                it.copy(step = LoginStep.TWO_FACTOR, challengeToken = outcome.challengeToken, code = "", info = "Enter your 2FA code")
            }
            is AuthOutcome.MultipleAccounts -> _state.update {
                it.copy(step = LoginStep.PICK_ACCOUNT, accounts = outcome.accounts)
            }
            is AuthOutcome.Error -> _state.update { it.copy(error = outcome.message) }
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
