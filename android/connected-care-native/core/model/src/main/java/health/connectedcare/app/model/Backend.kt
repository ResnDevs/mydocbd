package health.connectedcare.app.model

import kotlinx.serialization.Serializable

/** GET /platform/overview. */
@Serializable
data class PlatformOverview(
    val organizations: Int = 0,
    val users: Int = 0,
    val successfulPayments: Int = 0,
    val logins: Int = 0,
)

@Serializable
data class OrgCounts(
    val users: Int = 0,
    val patients: Int = 0,
    val chambers: Int = 0,
)

@Serializable
data class OrgSubscription(
    val status: String? = null,
    val plan: String? = null,
    val renewsAt: String? = null,
)

/** GET /platform/organizations item. */
@Serializable
data class PlatformOrg(
    val id: String,
    val slug: String? = null,
    val name: String? = null,
    val supportPhone: String? = null,
    val counts: OrgCounts = OrgCounts(),
    val subscription: OrgSubscription? = null,
    val createdAt: String? = null,
)

/** GET /platform/subscriptions item. */
@Serializable
data class PlatformSubscription(
    val id: String,
    val orgId: String? = null,
    val orgName: String? = null,
    val planName: String? = null,
    val status: String? = null,
    val active: Boolean = false,
    val seats: Int = 0,
    val renewsAt: String? = null,
    val totalBdt: Double? = null,
)

/** GET /platform/feature-flags item. */
@Serializable
data class FeatureFlag(
    val key: String,
    val enabled: Boolean = false,
    val description: String? = null,
    val updatedAt: String? = null,
)

/** GET /platform/login-logs item. */
@Serializable
data class LoginLog(
    val id: String,
    val userId: String? = null,
    val name: String? = null,
    val role: String? = null,
    val ip: String? = null,
    val device: String? = null,
    val createdAt: String? = null,
    val success: Boolean = true,
)

/** GET /platform/payments item. */
@Serializable
data class PlatformPayment(
    val id: String,
    val orgName: String? = null,
    val amount: Double = 0.0,
    val currency: String = "BDT",
    val status: String? = null,
    val gateway: String? = null,
    val createdAt: String? = null,
)

/** GET /health response. */
@Serializable
data class HealthStatus(
    val ok: Boolean = false,
    val db: String = "down",
    val redis: String = "optional",
    val uptimeSec: Long = 0,
    val counts: HealthCounts = HealthCounts(),
    val integrations: Map<String, Boolean>? = null,
)

@Serializable
data class HealthCounts(
    val patients: Int = 0,
    val users: Int = 0,
    val prescriptions: Int = 0,
    val drugs: Int = 0,
)

/**
 * GET /platform/users item. The backend also returns `passwordPlain`; it is intentionally
 * NOT declared here so it is never deserialized, held, or displayed by the app.
 */
@Serializable
data class PlatformUser(
    val id: String,
    val name: String? = null,
    val phone: String? = null,
    val email: String? = null,
    val role: UserRole,
    val active: Boolean = true,
    val organizationName: String? = null,
    val organizationKind: String? = null,
    val createdAt: String? = null,
)
