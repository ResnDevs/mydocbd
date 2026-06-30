package health.connectedcare.app.data.auth

import health.connectedcare.app.model.AccountSummary
import health.connectedcare.app.model.Session
import health.connectedcare.app.model.User

/** Result of sending an OTP. [debugOtp] is shown in SMS demo mode. */
data class SendOtpResult(
    val ok: Boolean,
    val debugOtp: String? = null,
    val error: String? = null,
)

/** Result of an auth attempt, mapped from the union AuthResponse + HTTP status. */
sealed interface AuthOutcome {
    data class Success(val session: Session, val home: String?) : AuthOutcome
    data class TwoFactor(val challengeToken: String, val user: User?) : AuthOutcome
    data class MultipleAccounts(val accounts: List<AccountSummary>) : AuthOutcome
    data class Error(val code: String, val message: String) : AuthOutcome
}
