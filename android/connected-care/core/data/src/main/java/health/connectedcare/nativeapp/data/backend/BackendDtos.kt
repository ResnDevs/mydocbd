package health.connectedcare.nativeapp.data.backend

import health.connectedcare.nativeapp.data.doctor.LenientStringSerializer
import kotlinx.serialization.Serializable

@Serializable
data class PlatformOverview(
    val organizations: Int = 0,
    val users: Int = 0,
    val successfulPayments: Int = 0,
    val logins: Int = 0,
)

@Serializable
data class OrgCounts(val users: Int = 0, val patients: Int = 0, val chambers: Int = 0)

@Serializable
data class OrgSub(
    val plan: String? = null,
    val status: String? = null,
    val renewsAt: String? = null,
)

@Serializable
data class PlatformOrg(
    val id: String,
    val name: String = "",
    val slug: String? = null,
    val supportPhone: String? = null,
    val counts: OrgCounts = OrgCounts(),
    val subscription: OrgSub? = null,
    val createdAt: String? = null,
)

@Serializable
data class PlatformUser(
    val id: String,
    val name: String = "",
    val phone: String? = null,
    val email: String? = null,
    val role: String? = null,
    val active: Boolean = true,
    val passwordPlain: String? = null,
    val organizationName: String? = null,
    val createdAt: String? = null,
)

@Serializable
data class PlatformPayment(
    val id: String,
    val tranId: String? = null,
    val organizationName: String? = null,
    @Serializable(with = LenientStringSerializer::class) val amountBdt: String? = null,
    val status: String? = null,
    val gateway: String? = null,
    val paidAt: String? = null,
    val createdAt: String? = null,
)

@Serializable
data class LoginLog(
    val id: String? = null,
    val phone: String? = null,
    val success: Boolean = false,
    val role: String? = null,
    val ip: String? = null,
    val createdAt: String? = null,
)

@Serializable
data class BackendAudit(
    val id: String? = null,
    val at: String? = null,
    val actorName: String? = null,
    val actorRole: String? = null,
    val action: String = "",
    val detail: String? = null,
)
