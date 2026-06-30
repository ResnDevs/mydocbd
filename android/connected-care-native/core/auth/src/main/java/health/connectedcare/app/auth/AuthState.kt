package health.connectedcare.app.auth

import health.connectedcare.app.model.Session
import health.connectedcare.app.network.TokenProvider
import health.connectedcare.app.network.UnauthorizedHandler
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Single source of truth for authentication. RootNavHost observes [session].
 * Implements [TokenProvider] + [UnauthorizedHandler] so :core:network can attach
 * the bearer token and clear the session on 401 without depending on this module's internals.
 */
class AuthState(
    private val store: SessionStore,
) : TokenProvider, UnauthorizedHandler {

    private val _session = MutableStateFlow(store.load())
    val session: StateFlow<Session?> = _session.asStateFlow()

    fun set(session: Session) {
        store.save(session)
        _session.value = session
    }

    fun clear() {
        store.clear()
        _session.value = null
    }

    override fun currentToken(): String? = store.token()

    override fun onUnauthorized() = clear()
}
