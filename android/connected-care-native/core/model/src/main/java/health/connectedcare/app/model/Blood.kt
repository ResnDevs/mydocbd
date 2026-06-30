package health.connectedcare.app.model

import kotlinx.serialization.Serializable

/** GET /blood/stats. */
@Serializable
data class BloodStats(
    val donorCount: Int = 0,
    val availableCount: Int = 0,
    val emergencyHotline: String? = null,
)

/** Public donor (donorToPublic). */
@Serializable
data class BloodDonor(
    val id: String,
    val name: String,
    val bloodGroup: String,
    val area: String? = null,
    val district: String? = null,
    val division: String? = null,
    val availability: String? = null,
    val lastDonationAt: String? = null,
    val donationCount: Int? = null,
)

/** Generic paginated envelope used by the blood search endpoint. */
@Serializable
data class Paginated<T>(
    val items: List<T> = emptyList(),
    val total: Int = 0,
    val limit: Int = 0,
    val offset: Int = 0,
    val page: Int = 1,
    val totalPages: Int = 1,
    val hasMore: Boolean = false,
)

/** POST /blood/donors/register. */
@Serializable
data class BloodDonorRegisterRequest(
    val name: String,
    val mobile: String,
    val bloodGroup: String,
    val district: String,
    val area: String,
    val lastDonationAt: String? = null,
)

/** POST /blood/requests (emergency "knock us"). */
@Serializable
data class BloodRequestRequest(
    val patientName: String,
    val contactPerson: String,
    val mobile: String,
    val bloodGroup: String,
    val bagsNeeded: Int,
    val hospitalName: String,
    val reason: String,
    val hospitalAddress: String? = null,
    val urgency: String = "normal",
    val notes: String? = null,
    val requesterEmail: String? = null,
)

@Serializable
data class IdResponse(
    val id: String? = null,
    val status: String? = null,
)

/** POST /blood/contact. */
@Serializable
data class BloodContactRequest(
    val name: String,
    val mobile: String,
    val subject: String,
    val message: String,
    val email: String? = null,
)
