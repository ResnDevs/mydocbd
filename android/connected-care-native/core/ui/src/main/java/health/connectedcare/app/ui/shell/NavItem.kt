package health.connectedcare.app.ui.shell

import androidx.compose.ui.graphics.vector.ImageVector

/** One primary navigation destination in a portal shell. [route] is the NavHost route. */
data class NavItem(
    val route: String,
    val label: String,
    val icon: ImageVector,
)
