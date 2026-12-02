package com.mydocbd.navigation

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.mydocbd.designsystem.*
import kotlinx.coroutines.launch

/**
 * The portal shell. All four navigation surfaces the web has:
 *
 *   hamburger  — in the top bar, opens the drawer
 *   side bar   — every destination, with section headers, active bar and badges
 *   top bar    — title, search, notification bell with unread dot, avatar
 *   bottom bar — the destinations flagged showInBottomNav
 *
 * The drawer and the bottom bar read one destination list, so a route cannot
 * appear in one and be missing from the other.
 *
 * The top bar deliberately reproduces the web's PHONE chrome, not its desktop
 * chrome: the stylesheet hides the breadcrumb under 680px, the language toggle
 * under 900px and the search field under 430px, so copying the desktop bar
 * would put things on a phone the web never shows there.
 */
@Composable
fun PortalShell(
    destinations: List<PortalDestination>,
    chrome: PortalChrome,
    onLogout: () -> Unit,
    topBarExtra: (@Composable () -> Unit)? = null,
) {
    val nav = rememberNavController()
    val drawerState = rememberDrawerState(DrawerValue.Closed)
    val scope = rememberCoroutineScope()
    val backStack by nav.currentBackStackEntryAsState()
    val currentRoute = backStack?.destination?.route
    val bottomItems = destinations.filter { it.showInBottomNav }
    val accent = Md.accent
    // While the keyboard is up, the bottom bar is ~120dp of navigation nobody is
    // using, taken from the form they are typing into. Hide it until it closes.
    val imeVisible = WindowInsets.ime.getBottom(LocalDensity.current) > 0
    // A video call claims the whole screen.
    val immersive = remember { mutableStateOf(false) }

    // Actions wire themselves from the destination list, so a button only shows
    // when the portal actually has somewhere to send it — no dead controls.
    fun find(vararg suffix: String) =
        destinations.firstOrNull { d -> suffix.any { d.route.endsWith(it) } }?.route
    val searchRoute = find("patients", "search")
    val bellRoute = find("notifications", "messages")
    val profileRoute = find("profile", "settings", "account")

    fun go(route: String) {
        scope.launch { drawerState.close() }
        nav.navigate(route) {
            popUpTo(nav.graph.findStartDestination().id) { saveState = true }
            launchSingleTop = true
            restoreState = true
        }
    }

    ModalNavigationDrawer(
        drawerState = drawerState,
        drawerContent = { PortalDrawer(destinations, currentRoute, chrome, accent, ::go, onLogout) },
    ) {
        Scaffold(
            // The activity is edge-to-edge, so `adjustResize` does not resize the
            // window any more and the IME arrives as an inset. Consuming it here
            // lifts the content AND the bottom bar clear of the keyboard, which is
            // what adjustResize used to do — without it every field in the lower
            // half of a form screen is typed at blind.
            modifier = Modifier.imePadding(),
            containerColor = MaterialTheme.colorScheme.background,
            topBar = {
                PortalTopBar(
                    title = destinations.find { it.route == currentRoute }?.label ?: chrome.portalLabel,
                    chrome = chrome,
                    accent = accent,
                    onMenu = { scope.launch { drawerState.open() } },
                    onSearch = searchRoute?.let { r -> { go(r) } },
                    onBell = bellRoute?.let { r -> { go(r) } },
                    onProfile = profileRoute?.let { r -> { go(r) } },
                    extra = topBarExtra,
                )
            },
            bottomBar = {
                if (bottomItems.isNotEmpty() && !imeVisible && !immersive.value) {
                    NavigationBar(containerColor = MaterialTheme.colorScheme.surface) {
                        bottomItems.forEach { d ->
                            NavigationBarItem(
                                selected = d.route == currentRoute,
                                onClick = { go(d.route) },
                                icon = { Icon(d.icon, contentDescription = d.label) },
                                label = { Text(d.label, fontSize = CcType.x2xs, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                                colors = NavigationBarItemDefaults.colors(
                                    selectedIconColor = accent.primary,
                                    selectedTextColor = accent.primary,
                                    indicatorColor = accent.tint,
                                ),
                            )
                        }
                    }
                }
            },
        ) { pad ->
            CompositionLocalProvider(com.mydocbd.ui.LocalImmersive provides immersive) {
            Column(Modifier.padding(pad)) {
            NavHost(
                navController = nav,
                startDestination = destinations.first().route,
            ) {
                destinations.forEach { d -> composable(d.route) { d.content() } }
            }
            }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun PortalTopBar(
    title: String,
    chrome: PortalChrome,
    accent: CcAccent,
    onMenu: () -> Unit,
    onSearch: (() -> Unit)?,
    onBell: (() -> Unit)?,
    onProfile: (() -> Unit)?,
    extra: (@Composable () -> Unit)? = null,
) {
    TopAppBar(
        title = { Text(title, style = MaterialTheme.typography.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis) },
        navigationIcon = {
            IconButton(onClick = onMenu) { Icon(Icons.Filled.Menu, contentDescription = "Open menu") }
        },
        actions = {
            extra?.invoke()
            onSearch?.let { IconButton(onClick = it) { Icon(Icons.Filled.Search, contentDescription = "Search") } }
            onBell?.let {
                Box {
                    IconButton(onClick = it) { Icon(Icons.Filled.Notifications, contentDescription = "Notifications") }
                    if (chrome.unreadCount > 0) {
                        Box(
                            Modifier.align(Alignment.TopEnd).offset(x = (-10).dp, y = 10.dp)
                                .size(8.dp).clip(RoundedCornerShape(50)).background(CcLight.ColorOrange),
                        )
                    }
                }
            }
            onProfile?.let {
                Box(
                    Modifier.padding(end = CcSpace.s3).size(32.dp).clip(RoundedCornerShape(50))
                        .background(accent.primary).clickable(onClick = it),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(chrome.initials, color = Color.White, fontSize = CcType.sm, fontWeight = FontWeight.SemiBold)
                }
            }
        },
        colors = TopAppBarDefaults.topAppBarColors(
            containerColor = MaterialTheme.colorScheme.surface,
            titleContentColor = MaterialTheme.colorScheme.onSurface,
            navigationIconContentColor = MaterialTheme.colorScheme.onSurface,
            actionIconContentColor = MaterialTheme.colorScheme.onSurface,
        ),
    )
}

@Composable
private fun PortalDrawer(
    destinations: List<PortalDestination>,
    currentRoute: String?,
    chrome: PortalChrome,
    accent: CcAccent,
    onGo: (String) -> Unit,
    onLogout: () -> Unit,
) {
    val panel = accent.primaryDark
    val idle = Color(0xFFB6BAD2)

    ModalDrawerSheet(drawerContainerColor = panel, drawerContentColor = idle) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier.fillMaxWidth()
                .padding(start = CcSpace.s5, end = CcSpace.s5, top = CcSpace.s6, bottom = CcSpace.s4),
        ) {
            Box(
                Modifier.size(36.dp).clip(RoundedCornerShape(CcRadius.card))
                    .background(Brush.linearGradient(listOf(accent.primary, CcLight.ColorMint))),
                contentAlignment = Alignment.Center,
            ) {
                Text("M", color = panel, fontWeight = FontWeight.Bold, fontSize = CcType.md)
            }
            Spacer(Modifier.width(CcSpace.s3))
            Column {
                Text(chrome.brandName, color = Color.White, fontWeight = FontWeight.SemiBold, fontSize = CcType.md)
                Text(chrome.portalLabel, color = Color(0xFF7C82A6), fontSize = CcType.xs, fontWeight = FontWeight.Medium)
            }
        }

        Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) {
            destinations.forEach { d ->
                d.section?.let { sec ->
                    Text(
                        sec.uppercase(),
                        color = Color(0xFF5A6090),
                        fontSize = CcType.x2xs,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.padding(start = CcSpace.s4, end = CcSpace.s4, top = CcSpace.s4, bottom = CcSpace.s1),
                    )
                }
                DrawerRow(d, d.route == currentRoute, accent.primary, idle) { onGo(d.route) }
            }
            Spacer(Modifier.height(CcSpace.s4))
        }

        HorizontalDivider(color = Color.White.copy(alpha = 0.07f))
        if (chrome.userName.isNotBlank()) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth().padding(horizontal = CcSpace.s4, vertical = CcSpace.s3),
            ) {
                Box(
                    Modifier.size(34.dp).clip(RoundedCornerShape(50)).background(accent.primary),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(chrome.initials, color = Color.White, fontSize = CcType.sm, fontWeight = FontWeight.SemiBold)
                }
                Spacer(Modifier.width(CcSpace.s3))
                Column(Modifier.weight(1f)) {
                    Text(chrome.userName, color = Color.White, fontSize = CcType.base, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    if (chrome.userRole.isNotBlank()) {
                        Text(chrome.userRole, color = Color(0xFF7C82A6), fontSize = CcType.xs, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
            }
        }
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier.fillMaxWidth().clickable(onClick = onLogout)
                .padding(horizontal = CcSpace.s5, vertical = CcSpace.s4),
        ) {
            Icon(Icons.AutoMirrored.Filled.Logout, contentDescription = null, tint = Color(0xFFF3A6A6))
            Spacer(Modifier.width(CcSpace.s3))
            Text("Log out", color = Color(0xFFF3A6A6), fontSize = CcType.base)
        }
    }
}

/** Active row = accent left bar + tinted ground, matching `.sb-link.active`. */
@Composable
private fun DrawerRow(d: PortalDestination, selected: Boolean, accent: Color, idle: Color, onClick: () -> Unit) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        modifier = Modifier.fillMaxWidth().padding(horizontal = CcSpace.s3, vertical = 1.dp)
            .clip(RoundedCornerShape(CcRadius.btn))
            .background(if (selected) accent.copy(alpha = 0.22f) else Color.Transparent)
            .clickable(onClick = onClick)
            .padding(horizontal = CcSpace.s3, vertical = CcSpace.s2),
    ) {
        if (selected) {
            Box(Modifier.width(3.dp).height(18.dp).clip(RoundedCornerShape(2.dp)).background(CcLight.ColorMint))
            Spacer(Modifier.width(CcSpace.s2))
        } else {
            Spacer(Modifier.width(CcSpace.s2 + 3.dp))
        }
        Icon(d.icon, contentDescription = null, tint = if (selected) Color.White else idle, modifier = Modifier.size(18.dp))
        Spacer(Modifier.width(CcSpace.s3))
        Text(
            d.label,
            color = if (selected) Color.White else idle,
            fontSize = CcType.base,
            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f),
        )
        d.badge?.takeIf { it > 0 }?.let { n ->
            Box(
                Modifier.clip(RoundedCornerShape(50))
                    .background(if (selected) CcLight.ColorMint else CcLight.ColorOrange)
                    .padding(horizontal = CcSpace.s2, vertical = 1.dp),
            ) {
                Text(n.toString(), color = if (selected) CcDark.ColorPrimaryDark else Color.White, fontSize = CcType.xs, fontWeight = FontWeight.SemiBold)
            }
        }
    }
}
