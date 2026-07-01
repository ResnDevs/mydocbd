package health.connectedcare.app.ui.shell

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.NavigationRailItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.windowsizeclass.WindowWidthSizeClass
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import health.connectedcare.app.designsystem.theme.LocalCcColors
import health.connectedcare.app.designsystem.theme.LocalPortalAccent

/**
 * Adaptive portal shell. Compact width → bottom [NavigationBar]; medium/expanded → side [NavigationRail].
 * Pure layout: callers own the NavHost rendered in [content]. Nav item colors come from the
 * current [LocalPortalAccent], so each portal's bottom nav reflects its brand color.
 */
@Composable
fun PortalScaffold(
    items: List<NavItem>,
    selectedRoute: String,
    onSelect: (String) -> Unit,
    widthSizeClass: WindowWidthSizeClass,
    modifier: Modifier = Modifier,
    content: @Composable (Modifier) -> Unit,
) {
    val cc = LocalCcColors.current
    val accent = LocalPortalAccent.current
    val compact = widthSizeClass == WindowWidthSizeClass.Compact
    if (compact) {
        Scaffold(
            modifier = modifier,
            bottomBar = {
                NavigationBar(containerColor = cc.bg) {
                    items.forEach { item ->
                        NavigationBarItem(
                            selected = item.route == selectedRoute,
                            onClick = { onSelect(item.route) },
                            icon = { Icon(item.icon, contentDescription = item.label) },
                            label = { Text(item.label) },
                            colors = NavigationBarItemDefaults.colors(
                                selectedIconColor = accent.primary,
                                selectedTextColor = accent.primary,
                                indicatorColor = accent.primary.copy(alpha = 0.14f),
                                unselectedIconColor = cc.muted,
                                unselectedTextColor = cc.muted,
                            ),
                        )
                    }
                }
            },
        ) { inner -> content(Modifier.padding(inner)) }
    } else {
        Row(modifier.fillMaxSize()) {
            NavigationRail(containerColor = cc.bg) {
                items.forEach { item ->
                    NavigationRailItem(
                        selected = item.route == selectedRoute,
                        onClick = { onSelect(item.route) },
                        icon = { Icon(item.icon, contentDescription = item.label) },
                        label = { Text(item.label) },
                        colors = NavigationRailItemDefaults.colors(
                            selectedIconColor = accent.primary,
                            selectedTextColor = accent.primary,
                            indicatorColor = accent.primary.copy(alpha = 0.14f),
                            unselectedIconColor = cc.muted,
                            unselectedTextColor = cc.muted,
                        ),
                    )
                }
            }
            Box(Modifier.fillMaxSize()) { content(Modifier) }
        }
    }
}
