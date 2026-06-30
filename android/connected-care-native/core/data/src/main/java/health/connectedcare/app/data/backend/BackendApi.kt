package health.connectedcare.app.data.backend

import health.connectedcare.app.model.PlatformOrg
import health.connectedcare.app.model.PlatformOverview
import health.connectedcare.app.model.PlatformUser
import retrofit2.Response
import retrofit2.http.GET

interface BackendApi {
    @GET("platform/overview")
    suspend fun overview(): Response<PlatformOverview>

    @GET("platform/users")
    suspend fun users(): Response<List<PlatformUser>>

    @GET("platform/organizations")
    suspend fun organizations(): Response<List<PlatformOrg>>
}
