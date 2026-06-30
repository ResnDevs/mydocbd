package health.connectedcare.app.model

import kotlinx.serialization.Serializable

/** POST /me/push-token. */
@Serializable
data class PushTokenRequest(
    val token: String,
    val platform: String = "android",
)
