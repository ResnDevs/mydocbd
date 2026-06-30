package health.connectedcare.app.model

import kotlinx.serialization.Serializable

@Serializable
data class OrgRef(
    val id: String? = null,
    val name: String? = null,
    val kind: String? = null,
    val seatLimit: Int? = null,
    val pricePerSeatBdt: Int? = null,
)

/** GET /org/overview and GET /org/billing — org name/kind are nested under `org`. */
@Serializable
data class OrgInfo(
    val org: OrgRef? = null,
    val totalDoctors: Int = 0,
    val totalPatients: Int = 0,
    val activeDoctors: Int? = null,
    val pricePerSeatBdt: Int? = null,
    val monthlyTotalBdt: Int? = null,
    val seatLimit: Int? = null,
    val seatsLeft: Int? = null,
    val logoUrl: String? = null,
)

/** GET /org/doctors item. */
@Serializable
data class OrgDoctor(
    val id: String,
    val userId: String? = null,
    val name: String? = null,
    val phone: String? = null,
    val email: String? = null,
    val spec: String? = null,
    val external: Boolean = false,
    val active: Boolean = false,
    val chambers: List<ChamberRef> = emptyList(),
)
