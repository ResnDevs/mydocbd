package health.connectedcare.nativeapp.data.admin

import kotlinx.serialization.Serializable

@Serializable
data class UserBrief(
    val name: String? = null,
    val phone: String? = null,
    val email: String? = null,
    val active: Boolean? = null,
)

@Serializable
data class AdminDoctor(
    val id: String = "",
    val name: String? = null,
    val spec: String? = null,
    val bmdc: String? = null,
    val active: Boolean? = null,
    val user: UserBrief? = null,
) {
    val displayName: String get() = name ?: user?.name ?: "Doctor"
    val isActive: Boolean get() = active ?: user?.active ?: true
}

@Serializable
data class AdminRxPatient(val name: String? = null)

@Serializable
data class AdminRx(
    val id: String = "",
    val patient: AdminRxPatient? = null,
    val patientName: String? = null,
    val dx: String? = null,
    val status: String? = null,
    val issuedAt: String? = null,
    val createdAt: String? = null,
) {
    val who: String get() = patientName ?: patient?.name ?: "Patient"
    val whenText: String? get() = issuedAt ?: createdAt
}

@Serializable
data class AdminRxPage(val items: List<AdminRx> = emptyList())

@Serializable
data class ReviewDoctorUser(val name: String? = null)

@Serializable
data class ReviewDoctor(val user: ReviewDoctorUser? = null)

@Serializable
data class AdminReview(
    val id: String = "",
    val rating: Int = 0,
    val comment: String? = null,
    val patient: AdminRxPatient? = null,
    val doctor: ReviewDoctor? = null,
) {
    val patientName: String get() = patient?.name ?: "Patient"
    val doctorName: String get() = doctor?.user?.name ?: "Doctor"
}

@Serializable
data class AdminWeek(val label: String = "", val patients: Int = 0, val prescriptions: Int = 0)

@Serializable
data class AdminAnalytics(val weeklyVolume: List<AdminWeek> = emptyList())

@Serializable
data class FeatureFlags(val flags: Map<String, Boolean> = emptyMap())
