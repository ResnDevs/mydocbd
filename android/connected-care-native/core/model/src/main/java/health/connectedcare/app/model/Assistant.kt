package health.connectedcare.app.model

import kotlinx.serialization.Serializable

/** GET /dashboard/assistant. */
@Serializable
data class AssistantDashboard(
    val kpis: List<Kpi> = emptyList(),
)

/** POST /patients (assistant/doctor/admin create a patient). */
@Serializable
data class CreatePatientRequest(
    val name: String,
    val age: Int,
    val sex: String,
    val blood: String,
    val phone: String,
    val nameBn: String? = null,
)
