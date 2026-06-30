package health.connectedcare.app.data.push

import health.connectedcare.app.data.safeCall
import health.connectedcare.app.model.PushTokenRequest
import health.connectedcare.app.network.ApiResult
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class PushRepository @Inject constructor(
    private val api: PushApi,
) {
    /** Registers the FCM token with the backend for the signed-in user. */
    suspend fun registerToken(token: String): Boolean =
        safeCall { api.registerToken(PushTokenRequest(token = token, platform = "android")) } is ApiResult.Success
}
