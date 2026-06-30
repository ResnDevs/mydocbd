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

/** GET /dashboard/admin/analytics response. */
@Serializable
data class AdminAnalytics(
    val totalPatients: Int = 0,
    val totalPrescriptions: Int = 0,
    val totalRevenueBdt: Double = 0.0,
    val weeklyVolume: List<AdminWeeklyBucket> = emptyList(),
)

@Serializable
data class AdminWeeklyBucket(val label: String, val patients: Int = 0, val prescriptions: Int = 0)

/** GET /admin/staff item. */
@Serializable
data class StaffMember(
    val id: String,
    val userId: String? = null,
    val name: String? = null,
    val phone: String? = null,
    val email: String? = null,
    val role: String? = null,
    val active: Boolean = true,
    val doctorName: String? = null,
)

/** GET /audit item. */
@Serializable
data class AuditEntry(
    val id: String,
    val action: String? = null,
    val actor: String? = null,
    val role: String? = null,
    val target: String? = null,
    val ip: String? = null,
    val createdAt: String? = null,
    val detail: String? = null,
)

/** GET /admin/chambers item. */
@Serializable
data class AdminChamber(
    val id: String,
    val name: String,
    val city: String? = null,
    val address: String? = null,
    val phone: String? = null,
    val active: Boolean = true,
    val doctorId: String? = null,
)

/** GET /admin/payments item. */
@Serializable
data class Payment(
    val id: String,
    val amount: Double = 0.0,
    val currency: String = "BDT",
    val status: String? = null,
    val gateway: String? = null,
    val patientName: String? = null,
    val doctorName: String? = null,
    val createdAt: String? = null,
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
