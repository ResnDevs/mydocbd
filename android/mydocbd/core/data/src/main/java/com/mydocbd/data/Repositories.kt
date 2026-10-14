package com.mydocbd.data

import com.mydocbd.model.*
import com.mydocbd.network.ApiResult
import com.mydocbd.network.apiCall

/** Clinical reads and queue actions for the doctor and desk portals. */
class ClinicRepository(private val api: MyDocApi) {
    suspend fun doctorDashboard(): ApiResult<DoctorDashboard> = apiCall { api.doctorDashboard() }
    suspend fun queueState(chamberId: String): ApiResult<QueueState> = apiCall { api.queueState(chamberId) }
    suspend fun callNext(chamberId: String): ApiResult<OkResponse> = apiCall { api.callNext(ChamberBody(chamberId)) }
    suspend fun complete(chamberId: String): ApiResult<OkResponse> = apiCall { api.completeVisit(ChamberBody(chamberId)) }
    suspend fun skip(chamberId: String): ApiResult<OkResponse> = apiCall { api.skipVisit(ChamberBody(chamberId)) }
    suspend fun patients(page: Int = 1) = apiCall { api.patients(page) }
    suspend fun searchPatients(q: String) = apiCall { api.searchPatients(q) }
    suspend fun patient(id: String) = apiCall { api.patient(id) }
    suspend fun notifications() = apiCall { api.notifications() }
}

/**
 * Everything an Activity needs, built once.
 *
 * Deliberately a hand-rolled container rather than a DI framework: the graph is
 * small, and one readable file beats annotation processing for a team that has
 * to maintain this alongside a web app.
 */
class AppContainer(context: android.content.Context) {
    val sessionManager = SessionManager(context)
    val theme = ThemePreference(context)
    private val retrofit = com.mydocbd.network.ApiClient.retrofit(sessionManager.tokenStore)
    val api: MyDocApi = retrofit.create(MyDocApi::class.java)
    val clinic = ClinicRepository(api)

    /** Everything the ported screens read and write untyped. */
    val dynamic = DynamicRepository(retrofit.create(RawApi::class.java))
}
