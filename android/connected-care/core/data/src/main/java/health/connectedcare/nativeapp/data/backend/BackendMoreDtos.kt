package health.connectedcare.nativeapp.data.backend

import health.connectedcare.nativeapp.data.doctor.LenientStringSerializer
import kotlinx.serialization.Serializable

@Serializable
data class PlatformDoctor(
    val id: String = "",
    val name: String = "",
    val phone: String? = null,
    val spec: String? = null,
    val active: Boolean = true,
    val orgName: String? = null,
    val orgKind: String? = null,
    val status: String? = null,
    val plan: String? = null,
)

@Serializable
data class PlatformPlan(
    val id: String? = null,
    val name: String = "",
    @Serializable(with = LenientStringSerializer::class) val priceBdt: String? = null,
    val doctorCount: Int? = null,
)

@Serializable
data class Backup(
    val id: String = "",
    val status: String? = null,
    val source: String? = null,
    @Serializable(with = LenientStringSerializer::class) val patientCount: String? = null,
    @Serializable(with = LenientStringSerializer::class) val userCount: String? = null,
    val triggeredByName: String? = null,
    val createdAt: String? = null,
)

@Serializable
data class IntegrationRow(
    val provider: String? = null,
    val configured: Boolean = false,
)

@Serializable
data class IntegrationsDto(
    val payment: IntegrationRow? = null,
    val sms: IntegrationRow? = null,
    val email: IntegrationRow? = null,
    val storage: IntegrationRow? = null,
    val push: IntegrationRow? = null,
    val ai: IntegrationRow? = null,
    val webhooks: IntegrationRow? = null,
) {
    fun asList(): List<Pair<String, Boolean>> = listOfNotNull(
        payment?.let { "Payment gateway" to it.configured },
        sms?.let { "SMS gateway" to it.configured },
        email?.let { "Email gateway" to it.configured },
        storage?.let { "File storage" to it.configured },
        push?.let { "Push notifications" to it.configured },
        ai?.let { "AI assistant" to it.configured },
        webhooks?.let { "Webhooks" to it.configured },
    )
}

@Serializable
data class PlatformBloodDonor(
    val id: String? = null,
    val name: String = "",
    val bloodGroup: String? = null,
    val district: String? = null,
    val phone: String? = null,
)

/**
 * `admin/blood/donors` already returns `{items,total,limit,offset,page,
 * totalPages,hasMore}` server-side (`paginatedResponse` in blood-support.ts) --
 * the previous `bloodDonors(): List<PlatformBloodDonor>` API declaration was a
 * genuine deserialization mismatch (object parsed as a bare array always
 * throws), meaning this call never actually worked.
 */
@Serializable
data class PlatformBloodDonorPage(val items: List<PlatformBloodDonor> = emptyList(), val page: Int = 1, val hasMore: Boolean = false)

@Serializable
data class PlatformFlags(val flags: Map<String, Boolean> = emptyMap())

// ---- G2: backend console action bodies ----
@Serializable
data class CreateOrgBody(val name: String, val phone: String, val password: String, val email: String? = null)

@Serializable
data class PatchOrgBody(val name: String? = null, val slug: String? = null, val supportPhone: String? = null)

@Serializable
data class OrgSubscriptionBody(val planId: String? = null, val status: String? = null, val note: String? = null)

@Serializable
data class PlanBody(val name: String? = null, val priceBdt: Int? = null, val active: Boolean? = null)

@Serializable
data class CreateStaffBody(val name: String, val phone: String, val password: String, val email: String? = null, val role: String = "admin")

@Serializable
data class BroadcastBody(val role: String = "all", val title: String, val message: String)

@Serializable
data class SmsTemplate(val key: String = "", val body: String = "", val label: String? = null)

@Serializable
data class SmsTemplateBody(val body: String)

@Serializable
data class FlagsBody(val flags: Map<String, Boolean>)

@Serializable
data class AiIntegrationBody(val model: String)

@Serializable
data class ResetBody(val confirm: String)

@Serializable
data class PlatformRx(
    val id: String = "",
    val patientName: String? = null,
    val doctorName: String? = null,
    val orgName: String? = null,
    val dx: String? = null,
    val status: String? = null,
    val issuedAt: String? = null,
)

@Serializable
data class PlatformRxPage(val items: List<PlatformRx> = emptyList(), val page: Int = 1, val hasMore: Boolean = false)

@Serializable
data class PlatformPatient(
    val id: String = "",
    val name: String = "",
    val phone: String? = null,
    val orgName: String? = null,
    val organizationName: String? = null,
    @Serializable(with = LenientStringSerializer::class) val age: String? = null,
)

@Serializable
data class PlatformPatientPage(val items: List<PlatformPatient> = emptyList(), val page: Int = 1, val hasMore: Boolean = false)

@Serializable
data class AppNotification(
    val id: String = "",
    val title: String? = null,
    val message: String? = null,
    val body: String? = null,
    val read: Boolean = false,
    val createdAt: String? = null,
)

@Serializable
data class OkMsg(val ok: Boolean = false, val message: String? = null)
