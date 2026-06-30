package health.connectedcare.app.model

import kotlinx.serialization.Serializable

@Serializable
data class RevenueBranch(
    val branch: String? = null,
    val amount: String? = null,
    val widthPercent: Int = 0,
    val color: String? = null,
)

@Serializable
data class TopDoctor(
    val name: String? = null,
    val initials: String? = null,
    val specialty: String? = null,
    val branch: String? = null,
    val patientCount: Int = 0,
)

@Serializable
data class ActivityItem(
    val actor: String? = null,
    val action: String? = null,
    val timeAgo: String? = null,
)

/** GET /dashboard/admin. */
@Serializable
data class AdminDashboard(
    val title: String? = null,
    val subtitle: String? = null,
    val kpis: List<Kpi> = emptyList(),
    val revenueByBranch: List<RevenueBranch> = emptyList(),
    val topDoctors: List<TopDoctor> = emptyList(),
    val recentActivity: List<ActivityItem> = emptyList(),
)

@Serializable
data class ChamberRef(
    val id: String,
    val name: String? = null,
    val city: String? = null,
    val active: Boolean? = null,
)

@Serializable
data class Subscription(
    val status: String? = null,
    val active: Boolean = false,
    val planName: String? = null,
    val renewsAt: String? = null,
)

/** GET /admin/doctors item. */
@Serializable
data class AdminDoctor(
    val id: String,
    val userId: String? = null,
    val name: String? = null,
    val phone: String? = null,
    val email: String? = null,
    val active: Boolean = true,
    val spec: String? = null,
    val bmdc: String? = null,
    val chambers: List<ChamberRef> = emptyList(),
    val assistantCount: Int = 0,
    val subscription: Subscription? = null,
)
