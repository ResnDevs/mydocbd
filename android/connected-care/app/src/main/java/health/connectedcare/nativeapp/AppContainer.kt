package health.connectedcare.nativeapp

import android.content.Context
import health.connectedcare.nativeapp.auth.TokenStore
import health.connectedcare.nativeapp.network.ApiClient
import health.connectedcare.nativeapp.network.AuthRepository
import health.connectedcare.nativeapp.network.SessionManager

class AppContainer(context: Context) {
    private val tokenStore = TokenStore(context.applicationContext)
    private val api = ApiClient.create(tokenStore)
    val sessionManager = SessionManager(tokenStore, api)
    val authRepository = AuthRepository(api, sessionManager)
    val themeController = ThemeController(context.applicationContext)
}
