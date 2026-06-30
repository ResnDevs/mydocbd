package health.connectedcare.app.network

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

@Serializable
data class ErrorEnvelope(val error: ErrorBody)

/** Unified backend error shape: {"error":{"code":"...","message":"..."}}. */
@Serializable
data class ErrorBody(val code: String, val message: String) {
    companion object {
        fun parse(json: Json, raw: String): ErrorBody? = runCatching {
            json.decodeFromString(ErrorEnvelope.serializer(), raw).error
        }.getOrNull()
    }
}
