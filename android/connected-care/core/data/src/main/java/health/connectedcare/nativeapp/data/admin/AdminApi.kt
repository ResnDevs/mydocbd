package health.connectedcare.nativeapp.data.admin

import health.connectedcare.nativeapp.data.doctor.Patient
import health.connectedcare.nativeapp.data.doctor.PatientPage
import health.connectedcare.nativeapp.data.doctor.PatientSearchResult
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.PATCH
import retrofit2.http.Path
import retrofit2.http.Query

interface AdminApi {
    @GET("dashboard/admin")
    suspend fun dashboard(): AdminDashboard

    @GET("patients")
    suspend fun patients(@Query("page") page: Int, @Query("limit") limit: Int): PatientPage

    @GET("patients/search")
    suspend fun searchPatients(@Query("q") q: String, @Query("limit") limit: Int): PatientSearchResult

    @GET("patients/{id}")
    suspend fun patient(@Path("id") id: String): Patient

    @GET("patients/{id}/history")
    suspend fun patientHistory(@Path("id") id: String): List<AdminHistoryEvent>

    @GET("admin/staff")
    suspend fun staff(): List<StaffMember>

    @PATCH("admin/users/{id}")
    suspend fun setUserActive(@Path("id") id: String, @Body body: SetActiveBody): StaffMember

    @GET("audit")
    suspend fun audit(@Query("limit") limit: Int): List<AuditEvent>

    // ---- F5: admin round-out ----
    @GET("admin/doctors")
    suspend fun doctors(): List<AdminDoctor>

    @GET("admin/prescriptions")
    suspend fun prescriptions(): AdminRxPage

    @GET("admin/reviews")
    suspend fun reviews(): List<AdminReview>

    @GET("dashboard/admin/analytics")
    suspend fun analytics(): AdminAnalytics

    @GET("admin/feature-flags")
    suspend fun featureFlags(): FeatureFlags

    // ---- G3: admin actions ----
    @retrofit2.http.POST("admin/doctors")
    suspend fun createDoctor(@Body body: CreateDoctorBody): kotlinx.serialization.json.JsonObject

    @retrofit2.http.PATCH("admin/doctors/{id}")
    suspend fun patchDoctor(@Path("id") id: String, @Body body: PatchDoctorBody): kotlinx.serialization.json.JsonObject

    @retrofit2.http.DELETE("admin/doctors/{id}")
    suspend fun deleteDoctor(@Path("id") id: String): kotlinx.serialization.json.JsonObject

    @GET("admin/chambers")
    suspend fun chambers(): List<AdminChamber>

    @retrofit2.http.POST("admin/chambers")
    suspend fun createChamber(@Body body: ChamberBody): kotlinx.serialization.json.JsonObject

    @retrofit2.http.PATCH("admin/chambers/{id}")
    suspend fun patchChamber(@Path("id") id: String, @Body body: ChamberBody): kotlinx.serialization.json.JsonObject

    @retrofit2.http.DELETE("admin/chambers/{id}")
    suspend fun deleteChamber(@Path("id") id: String): kotlinx.serialization.json.JsonObject

    @GET("drugs")
    suspend fun drugs(@Query("q") q: String, @Query("limit") limit: Int): List<AdminDrug>

    @retrofit2.http.POST("admin/drugs")
    suspend fun createDrug(@Body body: DrugBody): kotlinx.serialization.json.JsonObject

    @retrofit2.http.DELETE("admin/drugs/{id}")
    suspend fun deleteDrug(@Path("id") id: String): kotlinx.serialization.json.JsonObject

    @GET("admin/organization")
    suspend fun organization(): AdminOrg

    @retrofit2.http.PATCH("admin/organization")
    suspend fun patchOrganization(@Body body: PatchAdminOrgBody): AdminOrg

    @retrofit2.http.PUT("admin/feature-flags")
    suspend fun putFlags(@Body body: AdminFlagsBody): kotlinx.serialization.json.JsonObject
}
