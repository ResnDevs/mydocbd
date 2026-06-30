package health.connectedcare.app.data.blood

import health.connectedcare.app.model.BloodContactRequest
import health.connectedcare.app.model.BloodDonor
import health.connectedcare.app.model.BloodDonorRegisterRequest
import health.connectedcare.app.model.BloodRequestRequest
import health.connectedcare.app.model.BloodStats
import health.connectedcare.app.model.IdResponse
import health.connectedcare.app.model.Paginated
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Query

interface BloodApi {
    @GET("blood/stats")
    suspend fun stats(): Response<BloodStats>

    @GET("blood/donors/search")
    suspend fun search(
        @Query("bloodGroup") bloodGroup: String? = null,
        @Query("district") district: String? = null,
        @Query("limit") limit: Int = 20,
    ): Response<Paginated<BloodDonor>>

    @POST("blood/donors/register")
    suspend fun register(@Body body: BloodDonorRegisterRequest): Response<IdResponse>

    @POST("blood/requests")
    suspend fun request(@Body body: BloodRequestRequest): Response<IdResponse>

    @POST("blood/contact")
    suspend fun contact(@Body body: BloodContactRequest): Response<IdResponse>
}
