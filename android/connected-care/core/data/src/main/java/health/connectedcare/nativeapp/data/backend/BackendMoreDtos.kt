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

@Serializable
data class PlatformFlags(val flags: Map<String, Boolean> = emptyMap())
