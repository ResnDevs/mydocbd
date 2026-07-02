package health.connectedcare.nativeapp.assistant

import android.content.Context
import health.connectedcare.nativeapp.auth.TokenStore
import health.connectedcare.nativeapp.data.assistant.AssistantRepository
import health.connectedcare.nativeapp.data.assistant.createAssistantRepository

class AssistantContainer(context: Context) {
    private val tokenStore = TokenStore(context.applicationContext)
    val repository: AssistantRepository = createAssistantRepository(tokenStore)
}
