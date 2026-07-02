package health.connectedcare.nativeapp.data.org

import kotlinx.serialization.Serializable

@Serializable
data class OrgInfo(
    val name: String = "",
    val seatLimit: Int? = null,
    val pricePerSeatBdt: Int? = null,
)

@Serializable
data class OrgSubscription(
    val active: Boolean = false,
    val status: String? = null,
    val renewsAt: String? = null,
    val note: String? = null,
)

@Serializable
data class OrgOverview(
    val org: OrgInfo = OrgInfo(),
    val activeDoctors: Int = 0,
    val totalDoctors: Int = 0,
    val totalPatients: Int = 0,
    val monthlyTotalBdt: Int = 0,
    val seatsLeft: Int = 0,
    val pricePerSeatBdt: Int = 0,
    val logoUrl: String? = null,
    val subscription: OrgSubscription = OrgSubscription(),
)

@Serializable
data class OrgChamber(val id: String, val name: String = "", val city: String? = null)

@Serializable
data class OrgDoctor(
    val id: String,
    val name: String = "",
    val phone: String? = null,
    val spec: String? = null,
    val active: Boolean = true,
    val external: Boolean = false,
    val chambers: List<OrgChamber> = emptyList(),
)

@Serializable
data class SetActiveBody(val active: Boolean)

@Serializable
data class SetActiveResult(val ok: Boolean = false, val active: Boolean = false)
