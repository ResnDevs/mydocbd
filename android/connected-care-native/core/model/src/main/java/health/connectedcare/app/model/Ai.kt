package health.connectedcare.app.model

import kotlinx.serialization.Serializable

@Serializable
data class AiChatMessage(
    val role: String,
    val content: String,
)

/** POST /ai/chat body. */
@Serializable
data class AiChatRequest(
    val message: String,
    val locale: String? = null,
    val patientId: String? = null,
    val history: List<AiChatMessage>? = null,
)

/** POST /ai/chat response. */
@Serializable
data class AiChatResponse(
    val reply: String,
    val source: String? = null,
    val disclaimer: String? = null,
)
