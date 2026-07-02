package health.connectedcare.nativeapp.navigation

import androidx.compose.foundation.layout.padding
import androidx.compose.material3.DrawerValue
import androidx.compose.material3.ModalNavigationDrawer
import androidx.compose.material3.Scaffold
import androidx.compose.material3.rememberDrawerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import kotlinx.coroutines.launch

/**
 * Portal shell: a hamburger [ModalNavigationDrawer] whose items and screens come
 * from [destinations], so each role (Doctor, Admin, …) supplies its own set.
 * The first destination is the start route.
 */
@Composable
fun RootNavHost(
    destinations: List<PortalDestination>,
    headerTitle: String = "Connected Care",
    onLogout: (() -> Unit)? = null,
) {
    val navController = rememberNavController()
    val drawerState = rememberDrawerState(DrawerValue.Closed)
    val scope = rememberCoroutineScope()
    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route
    val startRoute = destinations.first().route

    ModalNavigationDrawer(
        drawerState = drawerState,
        drawerContent = {
            PortalDrawer(
                items = destinations.map { DrawerItem(it.route, it.label, it.icon) },
                currentRoute = currentRoute,
                headerTitle = headerTitle,
                onLogout = onLogout,
                onItemClick = { item ->
                    scope.launch { drawerState.close() }
                    navController.navigate(item.route) {
                        popUpTo(navController.graph.findStartDestination().id) {
                            saveState = true
                        }
                        launchSingleTop = true
                        restoreState = true
                    }
                },
            )
        },
    ) {
        Scaffold(
            topBar = {
                PortalTopBar(
                    title = destinations.find { it.route == currentRoute }?.label ?: headerTitle,
                    onMenuClick = { scope.launch { drawerState.open() } },
                )
            },
        ) { padding ->
            NavHost(
                navController = navController,
                startDestination = startRoute,
                modifier = Modifier.padding(padding),
            ) {
                destinations.forEach { dest ->
                    composable(dest.route) { dest.content() }
                }
            }
        }
    }
}
