package com.mydocbd.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/**
 * The seven roles the API issues, matching the UserRole enum in the Prisma
 * schema. `lab_tech` is the diagnostic bench.
 */
object Roles {
    const val DOCTOR = "doctor"
    const val ASSISTANT = "assistant"
    const val ADMIN = "admin"
    const val PATIENT = "patient"
    const val ORG_OWNER = "org_owner"
    const val BACKEND_ADMIN = "backend_admin"
    const val LAB_TECH = "lab_tech"
}

/** Portal keys — must match the `.portal-*` classes in the web's tokens.css. */
object Portals {
    const val DOCTOR = "doctor"
    const val ASSISTANT = "assistant"
    const val ADMIN = "admin"
    const val PATIENT = "patient"
    const val ORG = "org"
    const val BACKEND = "backend"
    const val LAB = "lab"

    /** Which portal a signed-in role lands in. */
    fun forRole(role: String): String = when (role) {
        Roles.DOCTOR -> DOCTOR
        Roles.ASSISTANT -> ASSISTANT
        Roles.ADMIN -> ADMIN
        Roles.PATIENT -> PATIENT
        Roles.ORG_OWNER -> ORG
        Roles.BACKEND_ADMIN -> BACKEND
        Roles.LAB_TECH -> LAB
        else -> DOCTOR
    }

    fun label(portal: String): String = when (portal) {
        DOCTOR -> "Doctor Portal"
        ASSISTANT -> "Assistant Portal"
        ADMIN -> "Admin Console"
        PATIENT -> "Patient Portal"
        ORG -> "Organization Portal"
        BACKEND -> "Backend Console"
        LAB -> "Diagnostic Lab"
        else -> "MyDocBD"
    }
}

/**
 * The signed-in account.
 *
 * `role` deliberately has NO default, unlike the display DTOs. It decides which
 * portal opens, so a missing role must fail the sign-in loudly rather than
 * quietly default someone into the wrong person's console.
 */
@Serializable
data class SessionUser(
    val id: String,
    val orgId: String = "",
    val orgSlug: String? = null,
    val organizationName: String? = null,
    val role: String,
    val name: String,
    val phone: String = "",
    val email: String? = null,
)

@Serializable
data class LoginRequest(
    /** The API calls this `contact` — phone or email. */
    val contact: String,
    val password: String,
    val role: String? = null,
    val orgSlug: String? = null,
    /** Set only after the user picks one of several profiles on this number. */
    val userId: String? = null,
)

@Serializable
data class LoginResponse(
    val accessToken: String? = null,
    val user: SessionUser? = null,
    val requires2fa: Boolean = false,
    val challengeToken: String? = null,
)

@Serializable
data class MeResponse(val user: SessionUser)

@Serializable
data class ApiErrorBody(
    val error: ApiErrorDetail? = null,
    val message: String? = null,
)

@Serializable
data class ApiErrorDetail(val code: String? = null, val message: String? = null)

@Serializable
data class OkResponse(val ok: Boolean = true, @SerialName("message") val message: String? = null)
