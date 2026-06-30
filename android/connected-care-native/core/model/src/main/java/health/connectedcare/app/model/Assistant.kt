package health.connectedcare.app.model

import kotlinx.serialization.Serializable

/** GET /dashboard/assistant. */
@Serializable
data class AssistantDashboard(
    val kpis: List<Kpi> = emptyList(),
)

/** GET /desk/billing item. */
@Serializable
data class DeskInvoice(
    val id: String,
    val appointmentId: String? = null,
    val patientName: String? = null,
    val amountBdt: Double? = null,
    val paid: Boolean = false,
    val createdAt: String? = null,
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
