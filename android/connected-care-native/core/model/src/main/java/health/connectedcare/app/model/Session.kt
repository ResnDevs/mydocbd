package health.connectedcare.app.model

import kotlinx.serialization.Serializable

/** Transport DTO returned by POST /auth/login, /auth/otp/verify, /auth/pnv/login, /auth/2fa/complete. */
@Serializable
data class LoginResponse(
    val accessToken: String,
    val user: User,
    val home: String? = null,
)

/** Persisted session = token + user, decoupled from the transport DTO. */
@Serializable
data class Session(
    val token: String,
    val user: User,
)
