package health.connectedcare.nativeapp.data.doctor

import kotlinx.serialization.Serializable

@Serializable
data class Kpi(
    val label: String = "",
    @Serializable(with = LenientStringSerializer::class) val value: String = "",
)

@Serializable
data class QueueEntry(
    val id: String,
    @Serializable(with = LenientStringSerializer::class) val token: String? = null,
    val name: String = "",
    val meta: String? = null,
    val status: String? = null,
    val patientId: String? = null,
    val initialDiagnosis: String? = null,
)

@Serializable
data class DoctorDashboard(
    val kpis: List<Kpi> = emptyList(),
    val queuePreview: List<QueueEntry> = emptyList(),
    val current: QueueEntry? = null,
)

@Serializable
data class Chamber(
    val id: String,
    val name: String = "",
    val city: String? = null,
    val address: String? = null,
    val logoUrl: String? = null,
)

@Serializable
data class QueueState(
    val paused: Boolean = false,
    val waiting: List<QueueEntry> = emptyList(),
    val current: QueueEntry? = null,
)

@Serializable
data class ChamberIdBody(val chamberId: String)

@Serializable
data class OkResponse(val ok: Boolean = false)

@Serializable
data class Patient(
    val id: String,
    val name: String = "",
    val nameBn: String? = null,
    val init: String? = null,
    val age: Int? = null,
    val sex: String? = null,
    val blood: String? = null,
    val phone: String? = null,
    val conditions: List<String> = emptyList(),
    val allergies: List<String> = emptyList(),
)

@Serializable
data class PatientPage(
    val items: List<Patient> = emptyList(),
    val total: Int = 0,
    val page: Int = 1,
    val limit: Int = 50,
    val totalPages: Int = 1,
    val hasMore: Boolean = false,
)

@Serializable
data class PatientSearchResult(val items: List<Patient> = emptyList())

@Serializable
data class VitalReading(
    val at: String? = null,
    @Serializable(with = LenientStringSerializer::class) val bp: String? = null,
    @Serializable(with = LenientStringSerializer::class) val pulse: String? = null,
    @Serializable(with = LenientStringSerializer::class) val weight: String? = null,
    @Serializable(with = LenientStringSerializer::class) val glucose: String? = null,
    @Serializable(with = LenientStringSerializer::class) val temp: String? = null,
    val notes: String? = null,
)

@Serializable
data class VitalsHistory(
    val current: VitalReading? = null,
    val history: List<VitalReading> = emptyList(),
)

@Serializable
data class RecordVitalsBody(
    val bp: String? = null,
    val pulse: String? = null,
    val weight: String? = null,
    val glucose: String? = null,
    val temp: String? = null,
    val notes: String? = null,
)

@Serializable
data class HistoryEvent(
    val id: String? = null,
    val at: String? = null,
    val kind: String? = null,
    val title: String? = null,
    val detail: String? = null,
)

@Serializable
data class Drug(
    val id: String,
    val name: String = "",
    val generic: String? = null,
    val strength: String? = null,
    val form: String? = null,
    val manufacturer: String? = null,
)

@Serializable
data class PrescriptionLine(
    val name: String,
    val generic: String? = null,
    val dose: String? = null,
    val timing: String? = null,
    val duration: String? = null,
)

@Serializable
data class PrescriptionDraft(
    val id: String,
    val patientId: String? = null,
    val dx: String? = null,
    val advice: List<String> = emptyList(),
    val clinicalNote: String? = null,
    val status: String = "draft",
    val shareUrl: String? = null,
    val lines: List<PrescriptionLine> = emptyList(),
)

@Serializable
data class PrescriptionDraftLoad(
    val draft: PrescriptionDraft? = null,
    val queueInitialDiagnosis: String? = null,
)

@Serializable
data class SaveDraftBody(
    val patientId: String? = null,
    val dx: String? = null,
    val advice: List<String> = emptyList(),
    val clinicalNote: String? = null,
    val lines: List<PrescriptionLine> = emptyList(),
)

@Serializable
data class IssueBody(
    val clinicalNote: String? = null,
    val advice: List<String>? = null,
    val dx: String? = null,
)

@Serializable
data class SmsInfo(val sent: Boolean = false, val phone: String? = null)

@Serializable
data class PortalInfo(val registered: Boolean = false)

@Serializable
data class IssueResult(
    val id: String,
    val shareUrl: String? = null,
    val sms: SmsInfo = SmsInfo(),
    val portal: PortalInfo = PortalInfo(),
)

@Serializable
data class Appointment(
    val id: String,
    val patientId: String? = null,
    val name: String = "",
    val time: String? = null,
    val meta: String? = null,
    val initialDiagnosis: String? = null,
    val type: String? = null,
    val status: String? = null,
)

@Serializable
data class AppointmentPage(val items: List<Appointment> = emptyList())

@Serializable
data class AppointmentRequest(
    val id: String,
    val name: String = "",
    val ageMeta: String? = null,
    val source: String? = null,
    val reason: String? = null,
    val initialDiagnosis: String? = null,
    val slot: String? = null,
)
