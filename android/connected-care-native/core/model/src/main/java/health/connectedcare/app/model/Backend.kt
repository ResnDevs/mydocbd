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
