package health.connectedcare.app.model

import kotlinx.serialization.Serializable

/** GET /me — patient self profile. */
@Serializable
data class PatientProfile(
    val id: String,
    val name: String,
    val nameBn: String? = null,
    val init: String? = null,
    val age: Int? = null,
    val sex: String? = null,
    val blood: String? = null,
    val phone: String? = null,
    val district: String? = null,
    val area: String? = null,
    val isBloodDonor: Boolean = false,
    val lastDonationAt: String? = null,
    val donationCount: Int = 0,
    val avatarUrl: String? = null,
)

/** GET /me/appointments item. */
@Serializable
data class Appointment(
    val id: String,
    val slotAt: String,
    val chamber: String? = null,
    val status: String? = null,
    val type: String? = null,
    val initialDiagnosis: String? = null,
    val joinUrl: String? = null,
    val teleconsultProvider: String? = null,
)

/** GET /me/medicines item. */
@Serializable
data class Medicine(
    val id: String,
    val name: String,
    val generic: String? = null,
    val strength: String? = null,
    val form: String? = null,
    val manufacturer: String? = null,
    val priceBdt: Double? = null,
    val drugClass: String? = null,
    val timeOfDay: String? = null,
    val `when`: String? = null,
    val taken: Boolean = false,
)

/** GET /me/history item. */
@Serializable
data class HistoryEvent(
    val id: String,
    val type: String? = null,
    val cat: String? = null,
    val eventType: String? = null,
    val title: String? = null,
    val description: String? = null,
    val date: String? = null,
    val summary: String? = null,
    val doctor: String? = null,
    val shareUrl: String? = null,
)
