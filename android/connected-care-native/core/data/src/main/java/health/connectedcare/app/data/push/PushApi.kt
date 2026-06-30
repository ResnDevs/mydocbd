package health.connectedcare.app.data.push

import health.connectedcare.app.model.MessageResponse
import health.connectedcare.app.model.PushTokenRequest
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.POST

interface PushApi {
    @POST("me/push-token")
    suspend fun registerToken(@Body body: PushTokenRequest): Response<MessageResponse>
}
