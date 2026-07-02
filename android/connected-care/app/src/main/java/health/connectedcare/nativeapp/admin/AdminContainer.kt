package health.connectedcare.nativeapp.admin

import android.content.Context
import health.connectedcare.nativeapp.auth.TokenStore
import health.connectedcare.nativeapp.data.admin.AdminRepository
import health.connectedcare.nativeapp.data.admin.createAdminRepository

class AdminContainer(context: Context) {
    private val tokenStore = TokenStore(context.applicationContext)
    val repository: AdminRepository = createAdminRepository(tokenStore)
}
