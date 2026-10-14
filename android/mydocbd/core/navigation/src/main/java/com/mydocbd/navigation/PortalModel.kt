package com.mydocbd.navigation

import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.vector.ImageVector

/**
 * One destination in a portal.
 *
 * [section] and [badge] mirror the web sidebar's `{ sec: 'Clinic' }` markers and
 * `.sb-badge` counts, so the drawer groups and annotates exactly as the web does.
 * [showInBottomNav] promotes a destination to the bottom bar as well; the drawer
 * always lists everything.
 */
data class PortalDestination(
    val route: String,
    val label: String,
    val icon: ImageVector,
    val section: String? = null,
    val badge: Int? = null,
    val showInBottomNav: Boolean = false,
    val content: @Composable () -> Unit,
)

private val HONORIFICS = setOf("dr", "dr.", "prof", "professor", "md", "mr", "mrs", "ms", "mst", "engr")

/** Everything the shell needs to draw its chrome. */
data class PortalChrome(
    /** Accent key — must match a `.portal-*` class in the web's tokens.css. */
    val portal: String,
    val portalLabel: String,
    val brandName: String = "MyDocBD",
    val userName: String = "",
    val userRole: String = "",
    val unreadCount: Int = 0,
) {
    /**
     * Initials for the avatar: first + last name, or the first two letters.
     *
     * Honorifics are dropped first. Every doctor in this product is stored as
     * "Dr. <name>", so taking the first word verbatim rendered all of them as
     * "D<last initial>" — the same wrong initial for the entire role.
     */
    val initials: String
        get() {
            val parts = userName.trim().split(" ")
                .map { it.trim() }
                .filter { it.isNotBlank() }
                .filter { it.trimEnd('.').lowercase() !in HONORIFICS }
            return when {
                parts.isEmpty() -> userName.trim().take(1).uppercase().ifBlank { "?" }
                parts.size == 1 -> parts[0].take(2).uppercase()
                else -> "${parts.first().first()}${parts.last().first()}".uppercase()
            }
        }
}
