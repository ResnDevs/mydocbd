package health.connectedcare.nativeapp.data.patient

import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Path
import retrofit2.http.Query

interface PatientApi {
    @GET("me")
    suspend fun profile(): PatientProfile

    @GET("me/medicines")
    suspend fun medicines(): List<Medicine>

    @POST("me/medicines/{doseId}/taken")
    suspend fun markTaken(@Path("doseId") doseId: String): OkResponse

    @GET("me/prescriptions")
    suspend fun prescriptions(): List<PatientPrescription>

    @GET("me/appointments")
    suspend fun appointments(): List<PatientAppointment>

    @POST("me/appointments/{id}/cancel")
    suspend fun cancelAppointment(@Path("id") id: String): OkResponse

    @GET("me/queue")
    suspend fun queue(): QueueStatus

    // ---- F3: patient round-out ----
    @GET("me/history")
    suspend fun history(): List<PatientHistoryEvent>

    @GET("me/vitals")
    suspend fun vitals(): List<Vital>

    @POST("me/vitals")
    suspend fun recordVital(@Body body: RecordVitalBody): OkResponse

    @GET("me/reminders")
    suspend fun reminders(): List<Reminder>

    @POST("me/reminders/{id}/taken")
    suspend fun reminderTaken(@Path("id") id: String): OkResponse

    @GET("me/refills")
    suspend fun refills(): List<Refill>

    @POST("me/refills")
    suspend fun requestRefill(@Body body: Map<String, String>): OkResponse

    @GET("me/family")
    suspend fun family(): List<FamilyMember>

    @POST("me/family")
    suspend fun addFamily(@Body body: AddFamilyBody): OkResponse

    @GET("blood/donors/search")
    suspend fun searchDonors(
        @Query("bloodGroup") bloodGroup: String?,
        @Query("district") district: String?,
    ): BloodSearchPage

    @GET("blood/stats")
    suspend fun bloodStats(): BloodStats

    @POST("blood/requests")
    suspend fun requestBlood(@Body body: BloodRequestBody): OkResponse

    @POST("ai/chat")
    suspend fun aiChat(@Body body: PatientAiBody): PatientAiResponse
}
