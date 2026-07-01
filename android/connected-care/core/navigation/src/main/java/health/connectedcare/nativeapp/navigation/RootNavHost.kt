package health.connectedcare.nativeapp.navigation

import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Settings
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

private val drawerItems = listOf(
    DrawerItem(Routes.HOME, "Home", Icons.Filled.Home),
    DrawerItem(Routes.PROFILE, "Profile", Icons.Filled.Person),
    DrawerItem(Routes.SETTINGS, "Settings", Icons.Filled.Settings),
)

@Composable
fun RootNavHost(screenContent: @Composable (route: String) -> Unit) {
    val navController = rememberNavController()
    val drawerState = rememberDrawerState(DrawerValue.Closed)
    val scope = rememberCoroutineScope()
    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route

    ModalNavigationDrawer(
        drawerState = drawerState,
        drawerContent = {
            PortalDrawer(
                items = drawerItems,
                currentRoute = currentRoute,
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
                    title = drawerItems.find { it.route == currentRoute }?.label ?: "Connected Care",
                    onMenuClick = { scope.launch { drawerState.open() } },
                )
            },
        ) { padding ->
            NavHost(
                navController = navController,
                startDestination = Routes.HOME,
                modifier = Modifier.padding(padding),
            ) {
                composable(Routes.HOME) { screenContent(Routes.HOME) }
                composable(Routes.PROFILE) { screenContent(Routes.PROFILE) }
                composable(Routes.SETTINGS) { screenContent(Routes.SETTINGS) }
            }
        }
    }
}
