package health.connectedcare.nativeapp.data.patient

import kotlinx.serialization.Serializable

@Serializable
data class PatientHistoryEvent(
    val id: String? = null,
    val kind: String? = null,
    val title: String? = null,
    val detail: String? = null,
    val at: String? = null,
    val eventDate: String? = null,
    val doctorName: String? = null,
) {
    val whenText: String? get() = at ?: eventDate
}

@Serializable
data class Vital(
    val id: String? = null,
    val bp: String? = null,
    val pulse: String? = null,
    val weight: String? = null,
    val glucose: String? = null,
    val temp: String? = null,
    val recordedAt: String? = null,
    val at: String? = null,
) {
    val whenText: String? get() = recordedAt ?: at
}

@Serializable
data class RecordVitalBody(
    val bp: String? = null,
    val pulse: String? = null,
    val weight: String? = null,
    val glucose: String? = null,
    val temp: String? = null,
)

@Serializable
data class Reminder(
    val id: String = "",
    val medicineName: String = "",
    val dosage: String? = null,
    val times: List<String> = emptyList(),
    val active: Boolean = true,
)

@Serializable
data class Refill(
    val id: String = "",
    val prescriptionId: String? = null,
    val status: String? = null,
    val medicineName: String? = null,
    val requestedAt: String? = null,
)

@Serializable
data class FamilyMember(
    val id: String? = null,
    val name: String = "",
    val relation: String? = null,
    val phone: String? = null,
    val age: Int? = null,
)

@Serializable
data class AddFamilyBody(val name: String, val relation: String? = null, val phone: String? = null)

@Serializable
data class BloodDonor(
    val id: String? = null,
    val name: String = "",
    val bloodGroup: String? = null,
    val district: String? = null,
    val area: String? = null,
    val phone: String? = null,
    val availability: String? = null,
    val donationCount: Int = 0,
)

@Serializable
data class BloodSearchPage(
    val items: List<BloodDonor> = emptyList(),
    val total: Int = 0,
)

@Serializable
data class BloodStats(
    val totalDonors: Int = 0,
    val availableDonors: Int = 0,
    val emergencyHotline: String? = null,
)

@Serializable
data class BloodRequestBody(
    val patientName: String,
    val bloodGroup: String,
    val contactPhone: String,
    val district: String? = null,
    val note: String? = null,
)

// Patient AI chat (shared /ai/chat endpoint)
@Serializable
data class PatientAiBody(val message: String, val history: List<PatientAiTurn> = emptyList(), val locale: String = "en")

@Serializable
data class PatientAiTurn(val role: String, val content: String)

@Serializable
data class PatientAiResponse(val reply: String = "", val disclaimer: String? = null)
