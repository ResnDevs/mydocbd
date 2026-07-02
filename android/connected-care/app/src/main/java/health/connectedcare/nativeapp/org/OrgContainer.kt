package health.connectedcare.nativeapp.org

import android.content.Context
import health.connectedcare.nativeapp.auth.TokenStore
import health.connectedcare.nativeapp.data.org.OrgRepository
import health.connectedcare.nativeapp.data.org.createOrgRepository

class OrgContainer(context: Context) {
    private val tokenStore = TokenStore(context.applicationContext)
    val repository: OrgRepository = createOrgRepository(tokenStore)
}
