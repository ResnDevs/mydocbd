package health.connectedcare.nativeapp.data.doctor

import kotlinx.serialization.Serializable

// ---- Drug search (extended) ----
@Serializable
data class DrugClass(val name: String = "", val count: Int = 0)

// ---- Follow-up center ----
@Serializable
data class FollowUp(
    val id: String = "",
    val name: String = "",
    val init: String? = null,
    val phone: String? = null,
    val lastVisit: String? = null,
    val daysOverdue: Int = 0,
    val lastDiagnosis: String? = null,
)

// ---- Analytics ----
@Serializable
data class WeeklyVolume(
    val label: String = "",
    val patients: Int = 0,
    val prescriptions: Int = 0,
)

@Serializable
data class TopDiagnosis(
    val label: String = "",
    val count: Int = 0,
)

@Serializable
data class DoctorAnalytics(
    val weeklyVolume: List<WeeklyVolume> = emptyList(),
    val topDiagnoses: List<TopDiagnosis> = emptyList(),
)

// ---- My assistants ----
@Serializable
data class AssistantLink(
    val assistantId: String = "",
    val name: String = "",
    val email: String? = null,
    val status: String? = null,
    val perms: List<String> = emptyList(),
)

// Backend inviteAssistantBaseSchema: phone? + email? (at least one), name, chamberIds[], perms[]
@Serializable
data class InviteAssistantBody(
    val name: String,
    val phone: String? = null,
    val email: String? = null,
    val chamberIds: List<String> = emptyList(),
    val perms: List<String> = emptyList(),
)

// ---- Doctor profile ----
@Serializable
data class DoctorProfile(
    val id: String = "",
    val name: String = "",
    val email: String? = null,
    val spec: String? = null,
    val bmdc: String? = null,
    val init: String? = null,
    val grad: String? = null,
    val chambers: String? = null,
    @Serializable(with = LenientStringSerializer::class) val consultationFeeBdt: String? = null,
    val consultationHours: String? = null,
    val blood: String? = null,
    val district: String? = null,
    val area: String? = null,
    val isBloodDonor: Boolean = false,
    val avatarUrl: String? = null,
    val signatureUrl: String? = null,
)

@Serializable
data class UpdateProfileBody(
    val spec: String? = null,
    val consultationFeeBdt: Int? = null,
    val consultationHours: String? = null,
    val district: String? = null,
    val area: String? = null,
)

// ---- Subscription / billing ----
@Serializable
data class BillingPlan(
    val id: String? = null,
    val name: String = "",
    @Serializable(with = LenientStringSerializer::class) val priceBdt: String? = null,
)

@Serializable
data class Subscription(
    val status: String = "",
    val active: Boolean = false,
    val note: String? = null,
    val renewsAt: String? = null,
    val plan: BillingPlan? = null,
)

// ---- AI chat ----
@Serializable
data class AiChatBody(
    val message: String,
    val history: List<AiChatTurn> = emptyList(),
    val locale: String = "en",
)

@Serializable
data class AiChatTurn(val role: String, val content: String)

@Serializable
data class AiChatResponse(
    val reply: String = "",
    val source: String? = null,
    val disclaimer: String? = null,
)

// ---- Messages ----
@Serializable
data class InboxThread(
    val patientId: String = "",
    val patientName: String = "",
    val patientInit: String? = null,
    val patientPhone: String? = null,
    val lastMessage: String? = null,
    val lastAt: String? = null,
    val lastSenderName: String? = null,
)

@Serializable
data class ChatMessage(
    val id: String? = null,
    val body: String? = null,
    val text: String? = null,
    val senderRole: String? = null,
    val senderName: String? = null,
    val at: String? = null,
    val createdAt: String? = null,
) {
    val content: String get() = body ?: text ?: ""
    val timestamp: String? get() = at ?: createdAt
}

@Serializable
data class SendMessageBody(val body: String)

// ---- Chamber create (backend chamberInput: name/city/address required, schedule optional) ----
@Serializable
data class CreateChamberBody(
    val name: String,
    val city: String,
    val address: String,
    val schedule: String = "",
)

// ---- Follow-up remind ----
@Serializable
data class RemindResponse(val ok: Boolean = false, val sent: Boolean = false)

// ---- Billing pay (gateway checkout) ----
@Serializable
data class PayBody(val planId: String, val gateway: String = "bkash")

@Serializable
data class PayResponse(
    val paymentId: String? = null,
    val tranId: String? = null,
    val gatewayUrl: String? = null,
    val demoMode: Boolean = false,
)
