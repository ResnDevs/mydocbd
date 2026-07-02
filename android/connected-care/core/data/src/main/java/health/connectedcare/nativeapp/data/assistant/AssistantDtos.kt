package health.connectedcare.nativeapp.data.assistant

import kotlinx.serialization.Serializable

@Serializable
data class AssistantContext(
    val assistantId: String? = null,
    val doctorId: String? = null,
    val chamberId: String? = null,
    val permissions: List<String> = emptyList(),
)

@Serializable
data class ScheduleItem(
    val time: String? = null,
    val name: String = "",
    val meta: String? = null,
    val status: String? = null,
)

@Serializable
data class AssistantDashboard(
    val kpis: List<health.connectedcare.nativeapp.data.doctor.Kpi> = emptyList(),
    val schedule: List<ScheduleItem> = emptyList(),
)

@Serializable
data class DiagnosisBody(val initialDiagnosis: String)

@Serializable
data class NewPatientBody(
    val name: String,
    val age: Int,
    val sex: String,
    val blood: String,
    val phone: String,
)

@Serializable
data class CheckInBody(
    val chamberId: String,
    val patientId: String,
    val initialDiagnosis: String? = null,
)

@Serializable
data class CheckInResult(val token: String? = null)

@Serializable
data class OkResponse(val ok: Boolean = false)
