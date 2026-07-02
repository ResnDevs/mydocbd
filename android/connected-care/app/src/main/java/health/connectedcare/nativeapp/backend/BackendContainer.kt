package health.connectedcare.nativeapp.backend

import android.content.Context
import health.connectedcare.nativeapp.auth.TokenStore
import health.connectedcare.nativeapp.data.backend.BackendRepository
import health.connectedcare.nativeapp.data.backend.createBackendRepository

class BackendContainer(context: Context) {
    private val tokenStore = TokenStore(context.applicationContext)
    val repository: BackendRepository = createBackendRepository(tokenStore)
}
