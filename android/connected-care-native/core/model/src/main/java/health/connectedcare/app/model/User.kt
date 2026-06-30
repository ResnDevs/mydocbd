package health.connectedcare.app.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
enum class UserRole {
    @SerialName("doctor") DOCTOR,
    @SerialName("assistant") ASSISTANT,
    @SerialName("admin") ADMIN,
    @SerialName("patient") PATIENT,
    @SerialName("org_owner") ORG_OWNER,
    @SerialName("backend_admin") BACKEND_ADMIN,
}

@Serializable
data class AssistantContext(
    val doctorId: String,
    val chamberId: String,
)

/** Matches backend userPayload(): flat org fields + optional assistant context. */
@Serializable
data class User(
    val id: String,
    val orgId: String? = null,
    val orgSlug: String? = null,
    val organizationName: String? = null,
    val role: UserRole,
    val name: String? = null,
    val phone: String? = null,
    val email: String? = null,
    val context: AssistantContext? = null,
)
