package com.mydocbd.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Business
import androidx.compose.material.icons.filled.Check
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import com.mydocbd.data.AppContainer
import com.mydocbd.data.SessionState
import com.mydocbd.data.ThemeChoice
import com.mydocbd.designsystem.MdTheme
import com.mydocbd.designsystem.MdThemeMode
import com.mydocbd.feature.auth.LoginScreen
import com.mydocbd.model.Portals
import com.mydocbd.navigation.PortalChrome
import com.mydocbd.navigation.PortalShell
import com.mydocbd.ui.MdOfflineBar
import com.mydocbd.ui.bool
import com.mydocbd.ui.findRows
import com.mydocbd.ui.firstText
import com.mydocbd.ui.rememberIsOnline
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject

private data class BranchOption(val id: String, val name: String)

private val STAFF_PORTALS = setOf(Portals.DOCTOR, Portals.ASSISTANT, Portals.ADMIN, Portals.ORG, Portals.LAB)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val container = (application as MyDocBdApp).container
        setContent { Root(container) }
    }
}

/**
 * Chooses the portal from the signed-in role and themes the whole app with that
 * portal's accent, so the shell, the chrome and every screen agree.
 */
@Composable
private fun Root(container: AppContainer) {
    val state by container.sessionManager.state.collectAsState()
    val scope = rememberCoroutineScope()

    LaunchedEffect(Unit) { container.sessionManager.restore() }

    val portal = (state as? SessionState.SignedIn)?.let { Portals.forRole(it.user.role) } ?: Portals.DOCTOR

    // The web offers an explicit light/dark switch, so the app does too rather
    // than only following the system. The choice is remembered across launches.
    var themeChoice by remember { mutableStateOf(container.theme.choice) }
    val mode = when (themeChoice) {
        ThemeChoice.LIGHT -> MdThemeMode.LIGHT
        ThemeChoice.DARK -> MdThemeMode.DARK
        ThemeChoice.SYSTEM -> MdThemeMode.SYSTEM
    }

    MdTheme(portal = portal, mode = mode) {
        // The status bar inset is applied here, once, so the bar and the screen
        // below it cannot both reserve the same strip and leave a gap.
        Column(Modifier.fillMaxSize().statusBarsPadding()) {
            // Above everything, including the login screen — which is precisely
            // where someone needs to know the problem is their signal and not
            // their password.
            if (!rememberIsOnline()) MdOfflineBar()
            when (val s = state) {
                SessionState.Loading -> Box(Modifier.fillMaxSize(), Alignment.Center) {
                    CircularProgressIndicator(color = MaterialTheme.colorScheme.primary)
                }
                SessionState.SignedOut -> LoginScreen(
                    session = container.sessionManager,
                    themeChoice = themeChoice,
                    onThemeChange = { container.theme.choice = it; themeChoice = it },
                )
                is SessionState.SignedIn -> {
                    var branches by remember(s.user.id) { mutableStateOf<List<BranchOption>>(emptyList()) }
                    var restricted by remember(s.user.id) { mutableStateOf(false) }
                    var activeBranchId by remember(s.user.id) {
                        mutableStateOf(container.sessionManager.tokenStore.branchId)
                    }

                    LaunchedEffect(s.user.id, portal) {
                        if (portal !in STAFF_PORTALS) return@LaunchedEffect
                        container.dynamic.get("branches/mine").onSuccess { payload ->
                            restricted = payload.bool("restricted") == true
                            val list = payload.findRows("branches").filterIsInstance<JsonObject>().mapNotNull { row ->
                                val id = row.firstText("id") ?: return@mapNotNull null
                                val name = row.firstText("name") ?: return@mapNotNull null
                                BranchOption(id, name)
                            }
                            branches = list
                            if (activeBranchId != null && list.none { it.id == activeBranchId }) {
                                activeBranchId = null
                                container.sessionManager.tokenStore.branchId = null
                            }
                        }
                    }

                    // Keying the shell on activeBranchId reloads every visible list/board
                    // immediately with the new `x-branch-id` header from ApiClient.
                    key(activeBranchId) {
                        PortalShell(
                            destinations = destinationsFor(portal, container),
                            chrome = PortalChrome(
                                portal = portal,
                                portalLabel = Portals.label(portal),
                                userName = s.user.name,
                                userRole = s.user.organizationName ?: Portals.label(portal),
                            ),
                            onLogout = { scope.launch { container.sessionManager.logout() } },
                            topBarExtra = if (branches.size > 1) {
                                {
                                    BranchSwitcherAction(
                                        branches = branches,
                                        restricted = restricted,
                                        selectedId = activeBranchId,
                                        onSelect = { id ->
                                            container.sessionManager.tokenStore.branchId = id
                                            activeBranchId = id
                                        },
                                    )
                                }
                            } else null,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun BranchSwitcherAction(
    branches: List<BranchOption>,
    restricted: Boolean,
    selectedId: String?,
    onSelect: (String?) -> Unit,
) {
    var menuOpen by remember { mutableStateOf(false) }
    val currentLabel = branches.firstOrNull { it.id == selectedId }?.name
        ?: if (restricted) "My branches" else "All branches"

    Box {
        TextButton(onClick = { menuOpen = true }) {
            Icon(Icons.Filled.Business, contentDescription = "Switch branch")
            Text(
                currentLabel,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
        DropdownMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
            DropdownMenuItem(
                text = { Text(if (restricted) "All my branches" else "All branches") },
                trailingIcon = if (selectedId == null) { { Icon(Icons.Filled.Check, contentDescription = null) } } else null,
                onClick = {
                    menuOpen = false
                    onSelect(null)
                },
            )
            branches.forEach { b ->
                DropdownMenuItem(
                    text = { Text(b.name) },
                    trailingIcon = if (b.id == selectedId) { { Icon(Icons.Filled.Check, contentDescription = null) } } else null,
                    onClick = {
                        menuOpen = false
                        onSelect(b.id)
                    },
                )
            }
        }
    }
}
