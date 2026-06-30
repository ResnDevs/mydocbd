package health.connectedcare.app.network

/** Supplies the current bearer token. Implemented in :core:auth, keeping network independent of auth. */
fun interface TokenProvider {
    fun currentToken(): String?
}

/** Invoked when the server returns 401 so the session can be cleared. */
fun interface UnauthorizedHandler {
    fun onUnauthorized()
}
