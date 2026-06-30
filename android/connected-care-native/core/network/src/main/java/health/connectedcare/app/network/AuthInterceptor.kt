package health.connectedcare.app.network

import okhttp3.Interceptor
import okhttp3.Response

/** Attaches `Authorization: Bearer <token>` and signals 401s so the session can be cleared. */
class AuthInterceptor(
    private val tokenProvider: TokenProvider,
    private val onUnauthorized: UnauthorizedHandler,
) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val token = tokenProvider.currentToken()
        val request = if (!token.isNullOrBlank()) {
            chain.request().newBuilder()
                .addHeader("Authorization", "Bearer $token")
                .build()
        } else {
            chain.request()
        }
        val response = chain.proceed(request)
        if (response.code == 401) onUnauthorized.onUnauthorized()
        return response
    }
}
