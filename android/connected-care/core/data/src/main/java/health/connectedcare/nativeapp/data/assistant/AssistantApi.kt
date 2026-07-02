package health.connectedcare.nativeapp.data.assistant

import health.connectedcare.nativeapp.data.doctor.Patient
import health.connectedcare.nativeapp.data.doctor.PatientSearchResult
import health.connectedcare.nativeapp.data.doctor.QueueState
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.Path
import retrofit2.http.Query

interface AssistantApi {
    @GET("dashboard/assistant")
    suspend fun dashboard(): AssistantDashboard

    @GET("assistants/context")
    suspend fun context(): AssistantContext

    @GET("queue/state")
    suspend fun queueState(@Query("chamberId") chamberId: String): QueueState

    @PATCH("queue/entries/{id}/diagnosis")
    suspend fun setDiagnosis(@Path("id") id: String, @Body body: DiagnosisBody): OkResponse

    @GET("patients/search")
    suspend fun searchPatients(@Query("q") q: String, @Query("limit") limit: Int): PatientSearchResult

    @POST("patients")
    suspend fun createPatient(@Body body: NewPatientBody): Patient

    @POST("queue/check-in")
    suspend fun checkIn(@Body body: CheckInBody): CheckInResult
}
