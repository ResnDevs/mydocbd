package com.mydocbd.data

import android.content.Context
import com.mydocbd.model.LoginRequest
import com.mydocbd.model.SessionUser
import com.mydocbd.network.ApiClient
import com.mydocbd.network.ApiResult
import com.mydocbd.network.TokenStore
import com.mydocbd.network.apiCall
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

sealed interface SessionState {
    data object Loading : SessionState
    data object SignedOut : SessionState
    data class SignedIn(val user: SessionUser) : SessionState
}

/**
 * Owns the session: the token at rest, the signed-in user, and the single
 * decision of which portal the app shows.
 *
 * A stored token can be syntactically valid yet reference a user that no longer
 * exists — after a reseed, a role change, a deleted account. `restore()`
 * therefore validates against /auth/me rather than trusting the token, so the
 * app never strands someone on a portal full of 403s.
 */
class SessionManager(context: Context) {
    private val appContext = context.applicationContext
    val tokenStore = TokenStore(appContext)

    private val _state = MutableStateFlow<SessionState>(SessionState.Loading)
    val state: StateFlow<SessionState> = _state.asStateFlow()

    private val retrofit =
        ApiClient.retrofit(tokenStore, onUnauthorized = { _state.value = SessionState.SignedOut })
    private val api: MyDocApi = retrofit.create(MyDocApi::class.java)

    /** Sign-in and sign-up calls, which are untyped. See [AuthRepository]. */
    val auth = AuthRepository(retrofit.create(RawApi::class.java))

    suspend fun restore() {
        val token = tokenStore.token
        if (token.isNullOrBlank()) {
            _state.value = SessionState.SignedOut
            return
        }
        when (val r = apiCall { api.me() }) {
            is ApiResult.Ok -> {
                _state.value = SessionState.SignedIn(r.data.user)
                cache(r.data.user)
            }
            is ApiResult.Failure -> {
                // Only the server may end a session. A 401 means the token is
                // genuinely dead, so clear it. Anything else — no signal, DNS
                // down, the API restarting — is a transport problem, and
                // throwing the session away for it would sign a doctor out
                // mid-clinic and then deny them the network they need to sign
                // back in. Fall back to the account this token last belonged to.
                val rejected = r.status == 401 || r.status == 403
                val cached = if (rejected) null else cachedUser()
                when {
                    cached != null -> _state.value = SessionState.SignedIn(cached)
                    else -> {
                        tokenStore.clear()
                        _state.value = SessionState.SignedOut
                    }
                }
            }
        }
    }

    private fun cache(user: SessionUser) {
        tokenStore.cachedUser = runCatching {
            ApiClient.json.encodeToString(SessionUser.serializer(), user)
        }.getOrNull()
    }

    private fun cachedUser(): SessionUser? = tokenStore.cachedUser?.let { raw ->
        runCatching { ApiClient.json.decodeFromString(SessionUser.serializer(), raw) }.getOrNull()
    }

    suspend fun login(
        contact: String,
        password: String,
        role: String? = null,
        userId: String? = null,
    ): ApiResult<SessionUser> {
        return when (val r = apiCall { api.login(LoginRequest(contact.trim(), password, role, userId = userId)) }) {
            // A 401 from the LOGIN call means the credentials are wrong, not that
            // a session lapsed. The generic mapping in apiCall cannot know which
            // call it is wrapping, so the correction belongs here.
            is ApiResult.Failure ->
                if (r.status == 401) r.copy(message = "Wrong mobile/email or password.") else r
            is ApiResult.Ok -> {
                val body = r.data
                val token = body.accessToken
                val user = body.user
                if (token.isNullOrBlank() || user == null) {
                    ApiResult.Failure(
                        if (body.requires2fa) "This account needs two-factor sign-in, which isn't supported here yet."
                        else "Sign-in did not return a session.",
                    )
                } else {
                    tokenStore.token = token
                    _state.value = SessionState.SignedIn(user)
                    cache(user)
                    ApiResult.Ok(user)
                }
            }
        }
    }

    /**
     * Take a `{ accessToken, user }` payload from any path that establishes a
     * session — password, SMS code, or sign-up — and make it the live session.
     */
    fun adopt(payload: JsonElement): Result<SessionUser> = runCatching {
        val obj = payload.jsonObject
        val token = obj["accessToken"]?.jsonPrimitive?.content
            ?: error("Sign-in did not return a session.")
        val user = ApiClient.json.decodeFromJsonElement(
            SessionUser.serializer(),
            obj["user"] ?: error("Sign-in did not return an account."),
        )
        tokenStore.token = token
        _state.value = SessionState.SignedIn(user)
        cache(user)
        user
    }

    suspend fun logout() {
        runCatching { apiCall { api.logout() } }
        tokenStore.clear()
        _state.value = SessionState.SignedOut
    }
}
