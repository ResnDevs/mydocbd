package health.connectedcare.app.feature.backend

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Apartment
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.Group
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.windowsizeclass.WindowWidthSizeClass
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.font.FontWeight
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import health.connectedcare.app.designsystem.component.CcButton
import health.connectedcare.app.designsystem.component.CcButtonVariant
import health.connectedcare.app.designsystem.component.CcCard
import health.connectedcare.app.designsystem.component.CcTextField
import health.connectedcare.app.designsystem.theme.CcSpacing
import health.connectedcare.app.designsystem.theme.LocalCcColors
import health.connectedcare.app.model.PlatformOrg
import health.connectedcare.app.model.PlatformUser
import health.connectedcare.app.ui.AsyncContent

private val tabs = listOf(
    NavItemB("home", "Overview", Icons.Filled.Dashboard),
    NavItemB("users", "Users", Icons.Filled.Group),
    NavItemB("orgs", "Orgs", Icons.Filled.Apartment),
    NavItemB("more", "More", Icons.Filled.MoreHoriz),
)

private data class NavItemB(val route: String, val label: String, val icon: androidx.compose.ui.graphics.vector.ImageVector)

@Composable
fun BackendShell(onLogout: () -> Unit) {
    val vm: BackendViewModel = hiltViewModel()
    var route by rememberSaveable { mutableStateOf("home") }
    val widthDp = LocalConfiguration.current.screenWidthDp
    val sizeClass = if (widthDp < 600) WindowWidthSizeClass.Compact else WindowWidthSizeClass.Medium

    health.connectedcare.app.ui.shell.PortalScaffold(
        items = tabs.map { health.connectedcare.app.ui.shell.NavItem(it.route, it.label, it.icon) },
        selectedRoute = route,
        onSelect = { route = it },
        widthSizeClass = sizeClass,
    ) { inner ->
        when (route) {
            "home" -> BackendOverviewScreen(vm, inner)
            "users" -> BackendUsersScreen(vm, inner)
            "orgs" -> BackendOrgsScreen(vm, inner)
            "more" -> BackendMoreScreen(onLogout, inner)
        }
    }
}

@Composable
private fun BackendOverviewScreen(vm: BackendViewModel, modifier: Modifier) {
    val overview by vm.overview.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.md)) {
        Text("Platform overview", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(overview, onRetry = vm::refreshAll) { o ->
            Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                Tile("Organizations", o.organizations.toString(), Modifier.weight(1f))
                Tile("Users", o.users.toString(), Modifier.weight(1f))
            }
            Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                Tile("Payments", o.successfulPayments.toString(), Modifier.weight(1f))
                Tile("Logins", o.logins.toString(), Modifier.weight(1f))
            }
        }
    }
}

@Composable
private fun Tile(label: String, value: String, modifier: Modifier = Modifier) {
    val cc = LocalCcColors.current
    CcCard(modifier) {
        Text(value, style = MaterialTheme.typography.displaySmall, color = cc.primary)
        Text(label, style = MaterialTheme.typography.bodySmall, color = cc.muted)
    }
}

@Composable
private fun BackendUsersScreen(vm: BackendViewModel, modifier: Modifier) {
    val users by vm.users.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    var query by remember { mutableStateOf("") }
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Users", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        CcTextField(query, { query = it }, "Search users")
        AsyncContent(users, onRetry = vm::refreshAll) { list ->
            val filtered = if (query.isBlank()) list
            else list.filter { (it.name?.contains(query, true) == true) || it.phone?.contains(query) == true || it.organizationName?.contains(query, true) == true }
            if (filtered.isEmpty()) Text("No users.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            else LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                items(filtered, key = { it.id }) { UserRow(it) }
            }
        }
    }
}

@Composable
private fun UserRow(u: PlatformUser) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
            Column(Modifier.weight(1f)) {
                Text(u.name ?: "User", style = MaterialTheme.typography.titleMedium, color = cc.heading, fontWeight = FontWeight.SemiBold)
                Text(
                    listOfNotNull(u.role.name.lowercase(), u.organizationName, u.phone).joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall, color = cc.muted,
                )
            }
            Text(if (u.active) "active" else "off", style = MaterialTheme.typography.bodySmall, color = if (u.active) cc.success else cc.muted)
        }
    }
}

@Composable
private fun BackendOrgsScreen(vm: BackendViewModel, modifier: Modifier) {
    val orgs by vm.orgs.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Organizations", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(orgs, onRetry = vm::refreshAll) { list ->
            if (list.isEmpty()) Text("No organizations.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            else LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                items(list, key = { it.id }) { OrgRow(it) }
            }
        }
    }
}

@Composable
private fun OrgRow(o: PlatformOrg) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
            Column(Modifier.weight(1f)) {
                Text(o.name ?: o.slug ?: "Org", style = MaterialTheme.typography.titleMedium, color = cc.heading, fontWeight = FontWeight.SemiBold)
                Text(
                    "${o.counts.users} users · ${o.counts.patients} patients · ${o.counts.chambers} chambers",
                    style = MaterialTheme.typography.bodySmall, color = cc.muted,
                )
            }
            o.subscription?.status?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.muted) }
        }
    }
}

@Composable
private fun BackendMoreScreen(onLogout: () -> Unit, modifier: Modifier) {
    val cc = LocalCcColors.current
    val upcoming = listOf("Subscriptions", "Payments", "Gateways (SMS/Email/Storage/Push/AI)", "Webhooks", "Login logs", "Audit", "Feature flags", "Backups", "CMS", "Reports")
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.md)) {
        Text("More", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        CcCard(Modifier.fillMaxWidth()) {
            Column(verticalArrangement = Arrangement.spacedBy(CcSpacing.xs)) {
                upcoming.forEach { Text("$it — coming in a later build", style = MaterialTheme.typography.bodyMedium, color = cc.muted) }
            }
        }
        Spacer(Modifier.fillMaxWidth())
        CcButton("Sign out", onLogout, Modifier.fillMaxWidth(), variant = CcButtonVariant.GHOST)
    }
}
