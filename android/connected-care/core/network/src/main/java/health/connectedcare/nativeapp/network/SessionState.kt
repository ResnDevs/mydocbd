package health.connectedcare.nativeapp.network

import health.connectedcare.nativeapp.model.SessionUser

sealed interface SessionState {
    data object Unknown : SessionState
    data object Unauthenticated : SessionState
    data class Authenticated(val user: SessionUser) : SessionState
}
