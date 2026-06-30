package health.connectedcare.app.data.org

import health.connectedcare.app.model.OrgDoctor
import health.connectedcare.app.model.OrgInfo
import retrofit2.Response
import retrofit2.http.GET

interface OrgApi {
    @GET("org/overview")
    suspend fun overview(): Response<OrgInfo>

    @GET("org/billing")
    suspend fun billing(): Response<OrgInfo>

    @GET("org/doctors")
    suspend fun doctors(): Response<List<OrgDoctor>>
}
