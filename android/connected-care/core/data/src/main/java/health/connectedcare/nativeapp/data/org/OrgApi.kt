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

    @retrofit2.http.POST("org/doctors")
    suspend fun createDoctor(@Body body: CreateOrgDoctorBody): kotlinx.serialization.json.JsonObject
}

@kotlinx.serialization.Serializable
data class OrgChamberBody(val name: String, val city: String, val address: String, val schedule: String)

@kotlinx.serialization.Serializable
data class CreateOrgDoctorBody(
    val name: String,
    val phone: String,
    val password: String,
    val specialty: String,
    val chamber: OrgChamberBody,
    val email: String? = null,
    val bmdc: String? = null,
)
