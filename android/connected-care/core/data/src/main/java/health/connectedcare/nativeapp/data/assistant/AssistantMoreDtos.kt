package health.connectedcare.nativeapp.data.assistant

import kotlinx.serialization.Serializable

@Serializable
data class Report(
    val id: String = "",
    val title: String? = null,
    val name: String? = null,
    val kind: String? = null,
    val url: String? = null,
    val createdAt: String? = null,
) {
    val label: String get() = title ?: name ?: kind ?: "Report"
}

@Serializable
data class SendMsgBody(val body: String)
