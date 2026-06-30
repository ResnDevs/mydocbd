package health.connectedcare.app.data.auth

import health.connectedcare.app.model.AuthResponse
import health.connectedcare.app.model.ChangePasswordRequest
import health.connectedcare.app.model.ForgotPasswordRequest
import health.connectedcare.app.model.LoginRequest
import health.connectedcare.app.model.MessageResponse
import health.connectedcare.app.model.MultipleAccountsResponse
import health.connectedcare.app.model.OtpSendRequest
import health.connectedcare.app.model.OtpVerifyRequest
import health.connectedcare.app.model.PnvLoginRequest
import health.connectedcare.app.model.PnvStatus
import health.connectedcare.app.model.RegisterDoctorRequest
import health.connectedcare.app.model.RegisterPatientRequest
import health.connectedcare.app.model.RegisterSendOtpRequest
import health.connectedcare.app.model.RegisterVerifyOtpRequest
import health.connectedcare.app.model.ResetPasswordRequest
import health.connectedcare.app.model.Session
import health.connectedcare.app.model.TwoFaCompleteRequest
import health.connectedcare.app.model.UserRole
import health.connectedcare.app.network.ApiClient
import health.connectedcare.app.network.ErrorBody
import retrofit2.Response
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Auth API wrapper. Translates the backend's union response + HTTP status into a typed [AuthOutcome].
 * Holds no UI/session state — callers persist the session via AuthState on [AuthOutcome.Success].
 * Void-style calls return null on success or an error message on failure.
 */
@Singleton
class AuthRepository @Inject constructor(
    private val api: AuthApi,
) {
    private val json = ApiClient.json

    suspend fun loginWithPassword(contact: String, password: String, role: UserRole? = null, userId: String? = null): AuthOutcome =
        authCall { api.login(LoginRequest(contact = contact, password = password, role = role, userId = userId)) }

    suspend fun verifyOtp(contact: String, code: String, role: UserRole? = null, userId: String? = null): AuthOutcome =
        authCall { api.otpVerify(OtpVerifyRequest(contact = contact, code = code, role = role, userId = userId)) }

    suspend fun completeTwoFactor(challengeToken: String, code: String): AuthOutcome =
        authCall { api.twoFaComplete(TwoFaCompleteRequest(challengeToken, code)) }

    suspend fun pnvStatus(): PnvStatus? = try {
        val res = api.pnvStatus()
        if (res.isSuccessful) res.body() else null
    } catch (e: Exception) {
        null
    }

    suspend fun loginWithPnv(token: String, role: UserRole? = null): AuthOutcome =
        authCall { api.pnvLogin(PnvLoginRequest(token = token, role = role)) }

    suspend fun registerPatient(body: RegisterPatientRequest): AuthOutcome =
        authCall { api.registerPatient(body) }

    suspend fun registerDoctor(body: RegisterDoctorRequest): AuthOutcome =
        authCall { api.registerDoctor(body) }

    suspend fun sendOtp(contact: String): SendOtpResult =
        otpCall { api.otpSend(OtpSendRequest(contact)) }

    suspend fun forgotPassword(contact: String): String? =
        voidCall { api.forgotPassword(ForgotPasswordRequest(contact)) }

    suspend fun resetPassword(token: String, password: String): String? =
        voidCall { api.resetPassword(ResetPasswordRequest(token, password)) }

    suspend fun changePassword(currentPassword: String, newPassword: String): String? =
        voidCall { api.changePassword(ChangePasswordRequest(currentPassword, newPassword)) }

    suspend fun registerSendOtp(contact: String): SendOtpResult =
        otpCall { api.registerSendOtp(RegisterSendOtpRequest(contact)) }

    /** Returns the signupToken on success, or an error message. */
    suspend fun registerVerifyOtp(contact: String, code: String): Result<String> = try {
        val res = api.registerVerifyOtp(RegisterVerifyOtpRequest(contact, code))
        if (res.isSuccessful && res.body() != null) Result.success(res.body()!!.signupToken)
        else Result.failure(IllegalStateException(parseError(res).message))
    } catch (e: Exception) {
        Result.failure(e)
    }

    // ---- helpers ----

    private suspend fun authCall(block: suspend () -> Response<AuthResponse>): AuthOutcome =
        try {
            interpret(block())
        } catch (e: Exception) {
            AuthOutcome.Error("NETWORK", e.message ?: "Network error")
        }

    private suspend fun voidCall(block: suspend () -> Response<MessageResponse>): String? =
        try {
            val res = block()
            if (res.isSuccessful) null else parseError(res).message
        } catch (e: Exception) {
            e.message ?: "Network error"
        }

    private suspend fun otpCall(block: suspend () -> Response<MessageResponse>): SendOtpResult =
        try {
            val res = block()
            if (res.isSuccessful) SendOtpResult(ok = true, debugOtp = res.body()?.debugOtp)
            else SendOtpResult(ok = false, error = parseError(res).message)
        } catch (e: Exception) {
            SendOtpResult(ok = false, error = e.message ?: "Network error")
        }

    private fun interpret(res: Response<AuthResponse>): AuthOutcome {
        if (res.isSuccessful) {
            val body = res.body() ?: return AuthOutcome.Error("EMPTY", "Empty response")
            val token = body.accessToken
            val user = body.user
            val challenge = body.challengeToken
            return when {
                token != null && user != null -> AuthOutcome.Success(Session(token, user), body.home)
                body.requires2fa && challenge != null -> AuthOutcome.TwoFactor(challenge, user)
                else -> AuthOutcome.Error("UNEXPECTED", "Unexpected auth response")
            }
        }
        if (res.code() == 409) {
            val raw = res.errorBody()?.string().orEmpty()
            val err = ErrorBody.parse(json, raw)
            if (err?.code == "MULTIPLE_ACCOUNTS") {
                val accounts = runCatching {
                    json.decodeFromString(MultipleAccountsResponse.serializer(), raw).accounts
                }.getOrDefault(emptyList())
                return AuthOutcome.MultipleAccounts(accounts)
            }
            return AuthOutcome.Error(err?.code ?: "CONFLICT", err?.message ?: "Conflict")
        }
        val err = parseError(res)
        return AuthOutcome.Error(err.code, err.message)
    }

    private fun parseError(res: Response<*>): ErrorBody {
        val raw = res.errorBody()?.string().orEmpty()
        return ErrorBody.parse(json, raw) ?: ErrorBody("HTTP_${res.code()}", res.message().ifBlank { "Request failed" })
    }
}
