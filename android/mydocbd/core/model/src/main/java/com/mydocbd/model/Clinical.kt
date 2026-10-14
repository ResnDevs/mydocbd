package com.mydocbd.model

import kotlinx.serialization.Serializable

/* Clinical DTOs. Field names mirror the API responses exactly so no mapping
 * layer is needed between the wire and the screen.
 *
 * Every field carries a default on purpose. These are *display* payloads, and a
 * strict decode turns one missing field into a dead screen: /dashboard/doctor
 * omits `id` on its queuePreview rows, which killed the whole doctor dashboard
 * the moment a queue was non-empty while an empty queue looked perfectly fine.
 * A blank value in one cell is always better than no screen. The exception is
 * SessionUser.role in Session.kt, which stays required — see the note there. */

@Serializable
data class Patient(
    val id: String = "",
    val name: String = "",
    val age: Int = 0,
    val sex: String = "",
    val blood: String = "",
    val phone: String = "",
    val init: String = "",
    val conditions: List<String> = emptyList(),
    val allergies: List<String> = emptyList(),
)

@Serializable
data class QueueEntry(
    val id: String = "",
    val token: String = "",
    val name: String = "",
    val meta: String = "",
    val status: String = "waiting",
    val patientId: String? = null,
    val initialDiagnosis: String? = null,
)

@Serializable
data class QueueState(
    val paused: Boolean = false,
    val waiting: List<QueueEntry> = emptyList(),
    val current: QueueEntry? = null,
)

@Serializable
data class Kpi(
    val value: String = "",
    val label: String = "",
    val iconBg: String = "",
    val iconColor: String = "",
)

@Serializable
data class DashboardStats(
    val patients: Int = 0,
    val unreadMessages: Int = 0,
    val refillCount: Int = 0,
)

@Serializable
data class TodayAppointment(
    val id: String = "",
    val patientId: String = "",
    val name: String = "",
    val time: String = "",
    val type: String = "",
    val status: String = "",
)

@Serializable
data class DoctorDashboard(
    val kpis: List<Kpi> = emptyList(),
    val stats: DashboardStats? = null,
    val current: QueueEntry? = null,
    val queuePreview: List<QueueEntry> = emptyList(),
    val todayAppointments: List<TodayAppointment> = emptyList(),
)

@Serializable
data class AppNotification(
    val id: String = "",
    val title: String = "",
    val body: String = "",
    val unread: Boolean = false,
    val createdAt: String = "",
)
