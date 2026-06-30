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

/** GET /appointments/:id/teleconsult. */
@Serializable
data class TeleconsultRoom(
    val roomName: String,
    val joinUrl: String,
    val provider: String? = null,
    val patientName: String? = null,
    val chamber: String? = null,
    val slotAt: String? = null,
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

/** GET /chambers item (doctor or admin). */
@Serializable
data class Chamber(
    val id: String,
    val name: String,
    val city: String? = null,
    val address: String? = null,
    val phone: String? = null,
    val active: Boolean = true,
    val logoUrl: String? = null,
)

/** GET /doctor/follow-ups item. */
@Serializable
data class FollowUpEntry(
    val patientId: String,
    val name: String,
    val daysOverdue: Int = 0,
    val lastVisit: String? = null,
    val diagnosis: String? = null,
    val blood: String? = null,
)

/** GET /doctor/analytics response. */
@Serializable
data class DoctorAnalytics(
    val totalPatients: Int = 0,
    val totalPrescriptions: Int = 0,
    val totalRevenueBdt: Double = 0.0,
    val weeklyVolume: List<WeeklyBucket> = emptyList(),
)

@Serializable
data class WeeklyBucket(val label: String, val patients: Int = 0, val prescriptions: Int = 0)

/** GET /doctor/assistants item. */
@Serializable
data class AssistantListItem(
    val id: String,
    val userId: String? = null,
    val name: String? = null,
    val phone: String? = null,
    val email: String? = null,
    val active: Boolean = true,
    val chamberIds: List<String> = emptyList(),
)

/** GET /messages/inbox item. */
@Serializable
data class MessageThread(
    val id: String,
    val from: String? = null,
    val subject: String? = null,
    val preview: String? = null,
    val unread: Boolean = false,
    val createdAt: String? = null,
)

/** POST /prescriptions body. */
@Serializable
data class IssuePrescriptionRequest(
    val patientId: String,
    val dx: String,
    val lines: List<PrescriptionLine>,
    val advice: List<String> = emptyList(),
    val clinicalNote: String? = null,
)

@Serializable
data class PrescriptionLine(
    val name: String,
    val generic: String? = null,
    val dose: String,
    val timing: String,
    val duration: String,
)

/** POST /prescriptions response. */
@Serializable
data class IssuePrescriptionResponse(
    val id: String? = null,
    val shareUrl: String? = null,
    val message: String? = null,
)

/** POST /queue/check-in body. */
@Serializable
data class CheckInRequest(
    val patientId: String? = null,
    val name: String? = null,
    val phone: String? = null,
    val initialDiagnosis: String? = null,
    val chamberId: String? = null,
)

/** GET /queue/state response. */
@Serializable
data class QueueState(
    val current: QueueEntry? = null,
    val waiting: List<QueueEntry> = emptyList(),
    val chamberId: String? = null,
)

/** Doctor billing summary from /admin/doctors (own entry). */
@Serializable
data class DoctorBillingSummary(
    val plan: String? = null,
    val status: String? = null,
    val active: Boolean = false,
    val renewsAt: String? = null,
    val pricePerSeatBdt: Int? = null,
    val monthlyTotalBdt: Int? = null,
)

/** GET /billing/payments item (doctor billing). */
@Serializable
data class BillingPayment(
    val id: String,
    val amount: Double = 0.0,
    val currency: String = "BDT",
    val patientName: String? = null,
    val gateway: String? = null,
    val status: String? = null,
    val createdAt: String? = null,
)

/** GET /billing/status response (doctor). */
@Serializable
data class BillingStatus(
    val planName: String? = null,
    val status: String? = null,
    val active: Boolean = false,
    val renewsAt: String? = null,
)

/** GET /faq?role=xxx item. */
@Serializable
data class FaqItem(
    val question: String,
    val answer: String,
)

/** GET /faq response wrapper. */
@Serializable
data class FaqResponse(
    val items: List<FaqItem> = emptyList(),
)

/** GET /me/profile — doctor self profile. */
@Serializable
data class DoctorProfile(
    val id: String? = null,
    val name: String? = null,
    val email: String? = null,
    val phone: String? = null,
    val spec: String? = null,
    val bmdc: String? = null,
    val clinicName: String? = null,
    val bio: String? = null,
    val avatarUrl: String? = null,
)

/** POST /doctor/profile/avatar or /doctor/profile/signature response. */
@Serializable
data class UploadResponse(
    val ok: Boolean = false,
    val avatarUrl: String? = null,
    val signatureUrl: String? = null,
)
