package health.connectedcare.app.data.org

import health.connectedcare.app.model.CreateOrgDoctorRequest
import health.connectedcare.app.model.OrgDoctor
import health.connectedcare.app.model.OrgInfo
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.Path

interface OrgApi {
    @GET("org/overview")
    suspend fun overview(): Response<OrgInfo>

    @GET("org/billing")
    suspend fun billing(): Response<OrgInfo>

    @GET("org/doctors")
    suspend fun doctors(): Response<List<OrgDoctor>>

    @POST("org/doctors")
    suspend fun addDoctor(@Body body: CreateOrgDoctorRequest): Response<OrgDoctor>

    @PATCH("org/doctors/{id}/active")
    suspend fun setDoctorActive(@Path("id") id: String, @Body body: Map<String, Boolean>): Response<Unit>
}
