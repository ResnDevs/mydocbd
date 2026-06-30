package health.connectedcare.app.model

import kotlinx.serialization.Serializable

// ---- Requests (field names match backend zod schemas) ----

@Serializable
data class LoginRequest(
    val contact: String,
    val password: String,
    val role: UserRole? = null,
    val orgSlug: String? = null,
    val userId: String? = null,
)

@Serializable
data class OtpSendRequest(val contact: String)

@Serializable
data class OtpVerifyRequest(
    val contact: String,
    val code: String,
    val role: UserRole? = null,
    val orgSlug: String? = null,
    val userId: String? = null,
)

@Serializable
data class TwoFaCompleteRequest(
    val challengeToken: String,
    val code: String,
)

@Serializable
data class PnvLoginRequest(
    val token: String,
    val role: UserRole? = null,
    val orgSlug: String? = null,
    val userId: String? = null,
)

@Serializable
data class ForgotPasswordRequest(val contact: String)

@Serializable
data class ResetPasswordRequest(
    val token: String,
    val password: String,
)

@Serializable
data class RegisterSendOtpRequest(val contact: String)

@Serializable
data class RegisterVerifyOtpRequest(
    val contact: String,
    val code: String,
)

@Serializable
data class RegisterDoctorRequest(
    val signupToken: String,
    val name: String,
    val email: String,
    val password: String,
    val clinicName: String,
    val specialty: String,
    val bmdc: String,
    val phone: String? = null,
    val blood: String? = null,
    val district: String? = null,
    val area: String? = null,
    val isBloodDonor: Boolean = false,
)

@Serializable
data class RegisterPatientRequest(
    val signupToken: String,
    val name: String,
    val password: String,
    val age: Int,
    val sex: String,
    val blood: String,
    val nameBn: String? = null,
    val email: String? = null,
    val phone: String? = null,
    val district: String? = null,
    val area: String? = null,
    val isBloodDonor: Boolean = false,
)

// ---- Responses ----

/** Union of login/otp/2fa/register success + 2FA-challenge shapes. */
@Serializable
data class AuthResponse(
    val accessToken: String? = null,
    val user: User? = null,
    val home: String? = null,
    val requires2fa: Boolean = false,
    val challengeToken: String? = null,
)

@Serializable
data class AccountSummary(
    val userId: String,
    val role: UserRole,
    val name: String? = null,
    val phone: String? = null,
    val email: String? = null,
    val organizationName: String? = null,
    val label: String? = null,
)

/** 409 MULTIPLE_ACCOUNTS body = error envelope + accounts list. */
@Serializable
data class MultipleAccountsResponse(
    val accounts: List<AccountSummary> = emptyList(),
)

@Serializable
data class RegisterVerifyResponse(
    val signupToken: String,
)

/** Generic ok/message for otp-send, forgot, reset. `debugOtp` is present in SMS demo mode. */
@Serializable
data class MessageResponse(
    val ok: Boolean? = null,
    val message: String? = null,
    val code: String? = null,
    val debugOtp: String? = null,
    val expiresIn: Int? = null,
    val channel: String? = null,
)

@Serializable
data class PnvStatus(
    val enabled: Boolean = false,
    val primary: String? = null,
    val otpFallback: String? = null,
    val smsConfigured: Boolean = false,
    val demoOtpActive: Boolean = false,
    val testSessionAvailable: Boolean = false,
)

@Serializable
data class ChangePasswordRequest(
    val currentPassword: String,
    val newPassword: String,
)
