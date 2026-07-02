package health.connectedcare.nativeapp.data.patient

import health.connectedcare.nativeapp.data.doctor.LenientStringSerializer
import kotlinx.serialization.Serializable

@Serializable
data class PatientProfile(
    val id: String,
    val name: String = "",
    val init: String? = null,
    val age: Int? = null,
    val sex: String? = null,
    val blood: String? = null,
    val phone: String? = null,
    val conditions: List<String> = emptyList(),
    val allergies: List<String> = emptyList(),
    val avatarUrl: String? = null,
)

@Serializable
data class Medicine(
    val id: String,
    val name: String = "",
    val generic: String? = null,
    @Serializable(with = LenientStringSerializer::class) val strength: String? = null,
    val form: String? = null,
    val timeOfDay: String? = null,
    val `when`: String? = null,
    val taken: Boolean = false,
)

@Serializable
data class OkResponse(val ok: Boolean = false)

@Serializable
data class RxLine(
    val name: String = "",
    val generic: String? = null,
    @Serializable(with = LenientStringSerializer::class) val dose: String? = null,
    val timing: String? = null,
    val duration: String? = null,
)

@Serializable
data class PatientPrescription(
    val id: String,
    val dx: String? = null,
    val advice: List<String> = emptyList(),
    val clinicalNote: String? = null,
    val doctorName: String = "",
    val issuedAt: String? = null,
    val shareToken: String? = null,
    val lines: List<RxLine> = emptyList(),
)

@Serializable
data class PatientAppointment(
    val id: String,
    val slotAt: String? = null,
    val chamber: String? = null,
    val status: String? = null,
    val type: String? = null,
    val joinUrl: String? = null,
)

@Serializable
data class QueueStatus(
    val inQueue: Boolean = false,
    @Serializable(with = LenientStringSerializer::class) val token: String? = null,
    val status: String? = null,
    val chamber: String? = null,
    @Serializable(with = LenientStringSerializer::class) val position: String? = null,
    val etaLabel: String? = null,
)
