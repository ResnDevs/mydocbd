package health.connectedcare.nativeapp.network

import health.connectedcare.nativeapp.auth.TokenStore
import health.connectedcare.nativeapp.model.SessionUser
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

class SessionManager(
    private val tokenStore: TokenStore,
    private val api: AuthApi,
) {
    private val _state = MutableStateFlow<SessionState>(SessionState.Unknown)
    val state: StateFlow<SessionState> = _state.asStateFlow()

    suspend fun restore() {
        val token = tokenStore.getToken()
        if (token == null) {
            _state.value = SessionState.Unauthenticated
            return
        }
        _state.value = try {
            val me = api.me()
            SessionState.Authenticated(me.user)
        } catch (e: Exception) {
            tokenStore.clearToken()
            SessionState.Unauthenticated
        }
    }

    fun setAuthenticated(token: String, user: SessionUser) {
        tokenStore.saveToken(token)
        _state.value = SessionState.Authenticated(user)
    }

    fun logout() {
        tokenStore.clearToken()
        _state.value = SessionState.Unauthenticated
    }
}
