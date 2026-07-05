package health.connectedcare.nativeapp.navigation

import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.vector.ImageVector

/**
 * One top-level drawer destination for a portal: its route, drawer label/icon,
 * and the composable shown when it's selected. The portal (Doctor, Admin, …)
 * builds the list; RootNavHost renders the drawer + NavHost from it.
 *
 * [showInBottomNav] promotes a destination to the bottom navigation bar too —
 * it still also appears in the drawer, the bottom bar is just a shortcut.
 */
data class PortalDestination(
    val route: String,
    val label: String,
    val icon: ImageVector,
    val showInBottomNav: Boolean = false,
    val content: @Composable () -> Unit,
)
