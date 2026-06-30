package health.connectedcare.app.network

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

@Serializable
data class ErrorEnvelope(val error: ErrorBody)

/** Fastify default thrown-error shape: {"statusCode":404,"error":"Not Found","message":"…"}. */
@Serializable
data class FastifyError(
    val statusCode: Int? = null,
    val error: String? = null,
    val message: String? = null,
)

/**
 * Normalized backend error. Handles both contracts the API emits:
 *  - structured envelope: {"error":{"code":"…","message":"…"}}  (e.g. 409 MULTIPLE_ACCOUNTS)
 *  - Fastify default:      {"statusCode":…,"error":"…","message":"…"}  (thrown errors)
 */
@Serializable
data class ErrorBody(val code: String, val message: String) {
    companion object {
        fun parse(json: Json, raw: String): ErrorBody? {
            if (raw.isBlank()) return null
            runCatching {
                json.decodeFromString(ErrorEnvelope.serializer(), raw).error
            }.getOrNull()?.let { return it }
            runCatching {
                val f = json.decodeFromString(FastifyError.serializer(), raw)
                val msg = f.message?.takeIf { it.isNotBlank() } ?: f.error ?: return@runCatching null
                ErrorBody(code = f.error ?: f.statusCode?.toString() ?: "ERROR", message = msg)
            }.getOrNull()?.let { return it }
            return null
        }
    }
}
