package health.connectedcare.nativeapp.data.org

import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.PATCH
import retrofit2.http.Path

interface OrgApi {
    @GET("org/overview")
    suspend fun overview(): OrgOverview

    @GET("org/billing")
    suspend fun billing(): OrgOverview

    @GET("org/doctors")
    suspend fun doctors(): List<OrgDoctor>

    @PATCH("org/doctors/{id}/active")
    suspend fun setActive(@Path("id") id: String, @Body body: SetActiveBody): SetActiveResult
}
