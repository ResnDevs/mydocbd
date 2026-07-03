package health.connectedcare.nativeapp.network

import health.connectedcare.nativeapp.model.ApiErrorEnvelope
import health.connectedcare.nativeapp.model.FlatErrorBody
import health.connectedcare.nativeapp.model.ForgotPasswordRequest
import health.connectedcare.nativeapp.model.LoginRequest
import health.connectedcare.nativeapp.model.MultipleAccountsBody
import health.connectedcare.nativeapp.model.OtpSendRequest
import health.connectedcare.nativeapp.model.OtpSendResponse
import health.connectedcare.nativeapp.model.OtpVerifyRequest
import health.connectedcare.nativeapp.model.RegisterDoctorRequest
import health.connectedcare.nativeapp.model.RegisterPatientRequest
import health.connectedcare.nativeapp.model.RegisterSendOtpRequest
import health.connectedcare.nativeapp.model.RegisterVerifyOtpRequest
import health.connectedcare.nativeapp.model.RegisterVerifyOtpResponse
import health.connectedcare.nativeapp.model.ResetPasswordRequest
import health.connectedcare.nativeapp.model.SessionUser
import okhttp3.ResponseBody
import retrofit2.HttpException
import java.io.IOException

fun normalizeContact(raw: String): String {
    val trimmed = raw.trim()
    return if (trimmed.contains("@")) trimmed.lowercase() else trimmed.replace(Regex("\\s"), "")
}

class AuthRepository(
    private val api: AuthApi,
    private val sessionManager: SessionManager,
) {
    private val json = ApiJson

    suspend fun sendOtp(contact: String): AuthResult<OtpSendResponse> =
        safeCall { api.sendOtp(OtpSendRequest(normalizeContact(contact))) }

    suspend fun verifyOtp(contact: String, code: String, userId: String? = null, role: String? = null): AuthResult<SessionUser> =
        handleAuthResponse {
            api.verifyOtp(OtpVerifyRequest(normalizeContact(contact), code, userId, role))
        }

    suspend fun loginWithPassword(contact: String, password: String, userId: String? = null, role: String? = null): AuthResult<SessionUser> =
        handleAuthResponse {
            api.login(LoginRequest(normalizeContact(contact), password, userId, role))
        }

    // ---- Firebase Phone Number Verification ----
    suspend fun pnvStatus(): AuthResult<PnvStatus> = safeCall { api.pnvStatus() }

    suspend fun pnvTestSession(): AuthResult<PnvTestSession> = safeCall { api.pnvTestSession() }

    /** Exchange a carrier-verified PNV token for a session (phone sign-in). */
    suspend fun pnvLogin(token: String, userId: String? = null, role: String? = null): AuthResult<SessionUser> =
        handleAuthResponse { api.pnvLogin(PnvLoginRequest(token, role, userId)) }

    // ---- shared account ----
    suspend fun changePassword(current: String, new: String): AuthResult<Unit> =
        safeCall { api.changePassword(ChangePasswordRequest(current, new)) }.let {
            when (it) { is AuthResult.Success -> AuthResult.Success(Unit); is AuthResult.Error -> it; else -> AuthResult.Error("Unexpected") }
        }
    suspend fun notifications(): AuthResult<List<NotificationItem>> = safeCall { api.notifications() }
    suspend fun readAllNotifications(): AuthResult<Unit> =
        safeCall { api.readAllNotifications() }.let {
            when (it) { is AuthResult.Success -> AuthResult.Success(Unit); is AuthResult.Error -> it; else -> AuthResult.Error("Unexpected") }
        }

    suspend fun registerSendOtp(contact: String): AuthResult<OtpSendResponse> =
        safeCall { api.registerSendOtp(RegisterSendOtpRequest(normalizeContact(contact))) }

    suspend fun registerVerifyOtp(contact: String, code: String): AuthResult<RegisterVerifyOtpResponse> =
        safeCall { api.registerVerifyOtp(RegisterVerifyOtpRequest(normalizeContact(contact), code)) }

    suspend fun registerDoctor(request: RegisterDoctorRequest): AuthResult<SessionUser> =
        handleAuthResponse { api.registerDoctor(request) }

    suspend fun registerPatient(request: RegisterPatientRequest): AuthResult<SessionUser> =
        handleAuthResponse { api.registerPatient(request) }

    suspend fun forgotPassword(contact: String): AuthResult<Unit> =
        safeCall { api.forgotPassword(ForgotPasswordRequest(normalizeContact(contact))) }.let {
            when (it) {
                is AuthResult.Success -> AuthResult.Success(Unit)
                is AuthResult.Error -> it
                else -> AuthResult.Error("Unexpected response")
            }
        }

    suspend fun resetPassword(token: String, password: String): AuthResult<Unit> =
        safeCall { api.resetPassword(ResetPasswordRequest(token, password)) }.let {
            when (it) {
                is AuthResult.Success -> AuthResult.Success(Unit)
                is AuthResult.Error -> it
                else -> AuthResult.Error("Unexpected response")
            }
        }

    /**
     * Best-effort server-side logout, then clear local session. The server call
     * is fire-and-forget: bearer tokens are stateless so a failed/slow call must
     * never block the user from logging out locally.
     */
    suspend fun logout() {
        runCatching { api.logout() }
        sessionManager.logout()
    }

    private suspend fun handleAuthResponse(block: suspend () -> health.connectedcare.nativeapp.model.AuthResponse): AuthResult<SessionUser> {
        return when (val result = safeCall(block)) {
            is AuthResult.Success -> {
                val body = result.data
                val challengeToken = body.challengeToken
                val accessToken = body.accessToken
                val user = body.user
                when {
                    body.requires2fa == true && challengeToken != null ->
                        AuthResult.Requires2fa(challengeToken)
                    accessToken != null && user != null -> {
                        sessionManager.setAuthenticated(accessToken, user)
                        AuthResult.Success(user)
                    }
                    else -> AuthResult.Error("Unexpected response from server")
                }
            }
            is AuthResult.Error -> result
            is AuthResult.MultipleAccounts -> result
            is AuthResult.Requires2fa -> result
        }
    }

    private suspend fun <T> safeCall(block: suspend () -> T): AuthResult<T> {
        return try {
            AuthResult.Success(block())
        } catch (e: HttpException) {
            parseError(e)
        } catch (e: IOException) {
            AuthResult.Error("Cannot reach the server. Check your connection.")
        } catch (e: Exception) {
            AuthResult.Error(e.message ?: "Something went wrong")
        }
    }

    private fun <T> parseError(e: HttpException): AuthResult<T> {
        val bodyString = e.response()?.errorBody()?.let { readErrorBody(it) } ?: return AuthResult.Error("Something went wrong")
        if (e.code() == 409) {
            runCatching { json.decodeFromString(MultipleAccountsBody.serializer(), bodyString) }
                .getOrNull()
                ?.takeIf { it.accounts.isNotEmpty() }
                ?.let { return AuthResult.MultipleAccounts(it.accounts) }
        }
        // Fastify's flat shape ({ statusCode, error: "...", message: "..." }) is
        // the common case; a few routes nest it as { error: { message } }. Try
        // flat first, then nested.
        val flatMessage = runCatching { json.decodeFromString(FlatErrorBody.serializer(), bodyString) }
            .getOrNull()?.message
        val nestedMessage = runCatching { json.decodeFromString(ApiErrorEnvelope.serializer(), bodyString) }
            .getOrNull()?.error?.message
        return AuthResult.Error(flatMessage ?: nestedMessage ?: "Something went wrong")
    }

    private fun readErrorBody(body: ResponseBody): String = body.use { it.string() }
}
