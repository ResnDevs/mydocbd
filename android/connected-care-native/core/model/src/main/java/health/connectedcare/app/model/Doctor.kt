package health.connectedcare.app.model

import kotlinx.serialization.Serializable

@Serializable
data class Kpi(
    val value: Int = 0,
    val label: String,
    val iconColor: String? = null,
    val iconBg: String? = null,
)

@Serializable
data class QueueEntry(
    val token: Int? = null,
    val name: String? = null,
    val meta: String? = null,
    val status: String? = null,
    val patientId: String? = null,
    val initialDiagnosis: String? = null,
)

/** GET /dashboard/doctor. */
@Serializable
data class DoctorDashboard(
    val kpis: List<Kpi> = emptyList(),
    val queuePreview: List<QueueEntry> = emptyList(),
    val current: QueueEntry? = null,
)

/** GET /patients item. */
@Serializable
data class PatientListItem(
    val id: String,
    val name: String,
    val nameBn: String? = null,
    val init: String? = null,
    val age: Int? = null,
    val sex: String? = null,
    val blood: String? = null,
    val phone: String? = null,
)

/** GET /appointments item (clinic-wide). */
@Serializable
data class DoctorAppointment(
    val id: String,
    val patientId: String? = null,
    val time: String,
    val name: String? = null,
    val meta: String? = null,
    val initialDiagnosis: String? = null,
    val type: String? = null,
    val status: String? = null,
)

/** GET /drugs item. */
@Serializable
data class Drug(
    val id: String,
    val name: String,
    val generic: String? = null,
    val strength: String? = null,
    val form: String? = null,
    val manufacturer: String? = null,
    val priceBdt: Double? = null,
    val drugClass: String? = null,
    val favorite: Boolean = false,
)
