package health.connectedcare.nativeapp.data.admin

import health.connectedcare.nativeapp.data.doctor.Kpi
import health.connectedcare.nativeapp.data.doctor.LenientStringSerializer
import kotlinx.serialization.Serializable

@Serializable
data class TopDoctor(
    val name: String = "",
    val initials: String? = null,
    val specialty: String? = null,
    val branch: String? = null,
    @Serializable(with = LenientStringSerializer::class) val patientCount: String? = null,
)

@Serializable
data class ActivityItem(
    val actor: String = "",
    val action: String = "",
    val timeAgo: String? = null,
)

@Serializable
data class AdminDashboard(
    val title: String? = null,
    val subtitle: String? = null,
    val kpis: List<Kpi> = emptyList(),
    val topDoctors: List<TopDoctor> = emptyList(),
    val recentActivity: List<ActivityItem> = emptyList(),
)

@Serializable
data class StaffMember(
    val id: String,
    val name: String = "",
    val email: String? = null,
    val role: String? = null,
    val branch: String? = null,
    val lastActive: String? = null,
    val active: Boolean = true,
)

@Serializable
data class SetActiveBody(val active: Boolean)

@Serializable
data class AdminHistoryEvent(
    val type: String? = null,
    val date: String? = null,
    val actor: String? = null,
    val details: String? = null,
)

@Serializable
data class AuditEvent(
    val id: String,
    val at: String? = null,
    val actorName: String? = null,
    val actorRole: String? = null,
    val action: String = "",
    val detail: String? = null,
)
