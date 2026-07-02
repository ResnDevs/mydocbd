package health.connectedcare.nativeapp.model

import kotlinx.serialization.Serializable

@Serializable
data class OtpSendRequest(val contact: String)

@Serializable
data class OtpSendResponse(
    val ok: Boolean = false,
    val channel: String? = null,
    val expiresIn: Int? = null,
    val debugOtp: String? = null,
)

@Serializable
data class OtpVerifyRequest(
    val contact: String,
    val code: String,
    val userId: String? = null,
    val role: String? = null,
    val orgSlug: String? = null,
)

@Serializable
data class LoginRequest(
    val contact: String,
    val password: String,
    val userId: String? = null,
    val role: String? = null,
    val orgSlug: String? = null,
)

@Serializable
data class AuthResponse(
    val accessToken: String? = null,
    val user: SessionUser? = null,
    val home: String? = null,
    val requires2fa: Boolean? = null,
    val challengeToken: String? = null,
)

@Serializable
data class AccountOption(
    val userId: String,
    val role: String,
    val name: String,
    val organizationName: String? = null,
    val label: String,
)

@Serializable
data class MultipleAccountsBody(
    val accounts: List<AccountOption> = emptyList(),
)

@Serializable
data class ApiErrorDetail(
    val code: String? = null,
    val message: String = "Something went wrong",
)

// Fastify's default error shape is flat: { statusCode, error: "Unauthorized",
// message: "..." }. Here `error` is a STRING, so this DTO only reads `message`
// and relies on ignoreUnknownKeys to skip the string `error` field.
@Serializable
data class FlatErrorBody(
    val message: String? = null,
)

// A few custom routes nest it instead as { error: { code, message } } — here
// `error` is an OBJECT. Kept separate because the two shapes disagree on the
// type of the `error` field.
@Serializable
data class ApiErrorEnvelope(
    val error: ApiErrorDetail? = null,
)

@Serializable
data class RegisterSendOtpRequest(val contact: String)

@Serializable
data class RegisterVerifyOtpRequest(val contact: String, val code: String)

@Serializable
data class RegisterVerifyOtpResponse(val signupToken: String, val contact: String)

@Serializable
data class RegisterDoctorRequest(
    val signupToken: String,
    val name: String,
    val email: String? = null,
    val phone: String? = null,
    val password: String,
    val clinicName: String,
    val specialty: String,
    val bmdc: String,
    val blood: String? = null,
    val district: String? = null,
    val area: String? = null,
    val isBloodDonor: Boolean = false,
)

@Serializable
data class RegisterPatientRequest(
    val signupToken: String,
    val name: String,
    val email: String? = null,
    val phone: String? = null,
    val password: String,
    val age: Int,
    val sex: String,
    val blood: String,
    val district: String? = null,
    val area: String? = null,
    val isBloodDonor: Boolean = false,
)

@Serializable
data class ForgotPasswordRequest(val contact: String)

@Serializable
data class ResetPasswordRequest(val token: String, val password: String)

@Serializable
data class SimpleOkResponse(val ok: Boolean = false, val message: String? = null)
