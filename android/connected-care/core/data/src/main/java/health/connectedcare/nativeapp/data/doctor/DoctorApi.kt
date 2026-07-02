package health.connectedcare.nativeapp.data.doctor

import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Path
import retrofit2.http.Query

interface DoctorApi {
    @GET("dashboard/doctor")
    suspend fun dashboard(): DoctorDashboard

    @GET("me/doctor/chambers")
    suspend fun chambers(): List<Chamber>

    @GET("queue/state")
    suspend fun queueState(@Query("chamberId") chamberId: String): QueueState

    @POST("queue/call-next")
    suspend fun callNext(@Body body: ChamberIdBody): QueueEntry

    @POST("queue/complete")
    suspend fun complete(@Body body: ChamberIdBody): OkResponse

    @POST("queue/skip")
    suspend fun skip(@Body body: ChamberIdBody): OkResponse

    @GET("patients")
    suspend fun patients(@Query("page") page: Int, @Query("limit") limit: Int): PatientPage

    @GET("patients/search")
    suspend fun searchPatients(@Query("q") q: String, @Query("limit") limit: Int): PatientSearchResult

    @GET("patients/{id}")
    suspend fun patient(@Path("id") id: String): Patient

    @GET("patients/{id}/vitals/history")
    suspend fun vitalsHistory(@Path("id") id: String): VitalsHistory

    @GET("patients/{id}/history")
    suspend fun patientHistory(@Path("id") id: String): List<HistoryEvent>

    @POST("patients/{id}/vitals")
    suspend fun recordVitals(@Path("id") id: String, @Body body: RecordVitalsBody): OkResponse

    @GET("drugs")
    suspend fun drugs(@Query("q") q: String, @Query("limit") limit: Int): List<Drug>

    @POST("prescriptions")
    suspend fun issuePrescription(@Body body: IssuePrescriptionBody): IssuedPrescription

    @GET("appointments")
    suspend fun appointments(): AppointmentPage

    @GET("appointments/requests")
    suspend fun appointmentRequests(): List<AppointmentRequest>

    @POST("appointments/requests/{id}/approve")
    suspend fun approveRequest(@Path("id") id: String): Appointment
}
