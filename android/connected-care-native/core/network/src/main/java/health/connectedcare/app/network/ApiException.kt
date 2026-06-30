package health.connectedcare.app.network

/** Thrown by repositories when an API call fails. [status] is the HTTP code (0 = transport/IO). */
class ApiException(
    val code: String,
    override val message: String,
    val status: Int,
) : Exception(message)
