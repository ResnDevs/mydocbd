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
data class Organization(
    val id: String,
    val name: String? = null,
    val slug: String? = null,
)

@Serializable
data class User(
    val id: String,
    val name: String? = null,
    val role: UserRole,
    val phone: String? = null,
    val email: String? = null,
    val organizationId: String? = null,
    val organization: Organization? = null,
)
