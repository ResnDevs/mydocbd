package health.connectedcare.app.data.patient

import health.connectedcare.app.data.safeCall
import health.connectedcare.app.model.Appointment
import health.connectedcare.app.model.HistoryEvent
import health.connectedcare.app.model.Medicine
import health.connectedcare.app.model.PatientProfile
import health.connectedcare.app.network.ApiResult
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class PatientRepository @Inject constructor(
    private val api: MeApi,
) {
    suspend fun profile(): ApiResult<PatientProfile> = safeCall { api.profile() }
    suspend fun appointments(): ApiResult<List<Appointment>> = safeCall { api.appointments() }
    suspend fun medicines(): ApiResult<List<Medicine>> = safeCall { api.medicines() }
    suspend fun history(): ApiResult<List<HistoryEvent>> = safeCall { api.history() }
    suspend fun markMedicineTaken(doseId: String): ApiResult<*> = safeCall { api.markTaken(doseId) }
}
