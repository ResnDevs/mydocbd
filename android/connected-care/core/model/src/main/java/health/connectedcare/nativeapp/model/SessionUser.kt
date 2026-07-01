package health.connectedcare.nativeapp.model

import kotlinx.serialization.Serializable

@Serializable
data class SessionUser(
    val id: String,
    val orgId: String,
    val orgSlug: String? = null,
    val organizationName: String? = null,
    val role: String,
    val name: String,
    val phone: String,
    val email: String? = null,
    val context: AssistantContext? = null,
)

@Serializable
data class AssistantContext(
    val doctorId: String,
    val chamberId: String,
)

object UserRoles {
    const val PATIENT = "patient"
    const val DOCTOR = "doctor"
    const val ASSISTANT = "assistant"
    const val ADMIN = "admin"
    const val ORG_OWNER = "org_owner"
    const val BACKEND_ADMIN = "backend_admin"

    val PRIVILEGED = setOf(DOCTOR, ASSISTANT, ADMIN, ORG_OWNER, BACKEND_ADMIN)
}
