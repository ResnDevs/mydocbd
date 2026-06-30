package health.connectedcare.app.feature.backend

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Apartment
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.Group
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.windowsizeclass.WindowWidthSizeClass
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.font.FontWeight
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import health.connectedcare.app.designsystem.component.CcButton
import health.connectedcare.app.designsystem.component.CcButtonSize
import health.connectedcare.app.designsystem.component.CcButtonVariant
import health.connectedcare.app.designsystem.component.CcCard
import health.connectedcare.app.designsystem.component.CcTextField
import health.connectedcare.app.designsystem.theme.CcColors
import health.connectedcare.app.designsystem.theme.CcSpacing
import health.connectedcare.app.designsystem.theme.LocalCcColors
import health.connectedcare.app.model.AuditEntry
import health.connectedcare.app.model.FeatureFlag
import health.connectedcare.app.model.HealthStatus
import health.connectedcare.app.model.LoginLog
import health.connectedcare.app.model.PlatformOrg
import health.connectedcare.app.model.PlatformPayment
import health.connectedcare.app.model.PlatformSubscription
import health.connectedcare.app.model.PlatformUser
import health.connectedcare.app.ui.AsyncContent
import health.connectedcare.app.ui.shell.NavItem
import health.connectedcare.app.ui.shell.PortalScaffold
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter

private val dtFmt = DateTimeFormatter.ofPattern("dd MMM · h:mm a")
private fun fmtDt(iso: String?) = iso?.let {
    runCatching { OffsetDateTime.parse(it).format(dtFmt) }.getOrDefault(it)
} ?: ""

private val tabs = listOf(
    NavItem("home", "Overview", Icons.Filled.Dashboard),
    NavItem("users", "Users", Icons.Filled.Group),
    NavItem("orgs", "Orgs", Icons.Filled.Apartment),
    NavItem("more", "More", Icons.Filled.MoreHoriz),
)

@Composable
fun BackendShell(onLogout: () -> Unit) {
    val vm: BackendViewModel = hiltViewModel()
    var route by rememberSaveable { mutableStateOf("home") }
    val widthDp = LocalConfiguration.current.screenWidthDp
    val sizeClass = if (widthDp < 600) WindowWidthSizeClass.Compact else WindowWidthSizeClass.Medium

    val subRoutes = setOf("subscriptions", "flags", "loginlogs", "payments_b", "audit_b", "status")

    if (route in subRoutes) {
        PortalScaffold(items = tabs, selectedRoute = "more", onSelect = { route = it }, widthSizeClass = sizeClass) { inner ->
            when (route) {
                "subscriptions" -> BackendSubscriptionsScreen(vm, inner)
                "flags" -> BackendFlagsScreen(vm, inner)
                "loginlogs" -> BackendLoginLogsScreen(vm, inner)
                "payments_b" -> BackendPaymentsScreen(vm, inner)
                "audit_b" -> BackendAuditScreen(vm, inner)
                "status" -> BackendStatusScreen(vm, inner)
            }
        }
        return
    }

    PortalScaffold(
        items = tabs,
        selectedRoute = route,
        onSelect = { route = it },
        widthSizeClass = sizeClass,
    ) { inner ->
        when (route) {
            "home" -> BackendOverviewScreen(vm, inner)
            "users" -> BackendUsersScreen(vm, inner)
            "orgs" -> BackendOrgsScreen(vm, inner)
            "more" -> BackendMoreScreen(vm, onLogout, onNav = { route = it }, inner)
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
private fun BackendMoreScreen(vm: BackendViewModel, onLogout: () -> Unit, onNav: (String) -> Unit, modifier: Modifier) {
    val cc = LocalCcColors.current
    val items = listOf(
        Triple("subscriptions", "Subscriptions", "Org subscription plans & billing"),
        Triple("flags", "Feature flags", "Toggle platform features"),
        Triple("loginlogs", "Login logs", "User sign-in history"),
        Triple("payments_b", "Payments", "All platform payments"),
        Triple("audit_b", "Audit log", "System audit trail"),
        Triple("status", "System status", "DB, Redis, uptime & integrations"),
    )
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.md)) {
        Text("More", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        Column(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
            items.forEach { (route, title, desc) ->
                CcCard(Modifier.fillMaxWidth()) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(title, style = MaterialTheme.typography.titleSmall, color = cc.heading)
                            Text(desc, style = MaterialTheme.typography.bodySmall, color = cc.muted)
                        }
                        CcButton("Open", { onNav(route) }, size = CcButtonSize.SM, variant = CcButtonVariant.GHOST)
                    }
                }
            }
        }
        CcButton("Sign out", onLogout, Modifier.fillMaxWidth(), variant = CcButtonVariant.GHOST)
    }
}

// --- Subscriptions ---

@Composable
private fun BackendSubscriptionsScreen(vm: BackendViewModel, modifier: Modifier) {
    val subs by vm.subscriptions.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    LaunchedEffect(Unit) { vm.loadSubscriptions() }
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Subscriptions", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(subs, onRetry = vm::loadSubscriptions) { list ->
            if (list.isEmpty()) Text("No subscriptions.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            else LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                items(list, key = { it.id }) { SubCard(it) }
            }
        }
    }
}

@Composable
private fun SubCard(s: PlatformSubscription) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(s.orgName ?: "Org", style = MaterialTheme.typography.titleMedium, color = cc.heading, fontWeight = FontWeight.SemiBold)
                Text(listOfNotNull(s.planName, "${s.seats} seats", s.renewsAt?.let { "Renews $it" }).joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall, color = cc.muted)
                s.totalBdt?.let { Text("৳ ${it.toLong()}/mo", style = MaterialTheme.typography.bodySmall, color = cc.text) }
            }
            Text(s.status ?: "—", style = MaterialTheme.typography.bodySmall,
                color = if (s.active) cc.success else cc.muted)
        }
    }
}

// --- Feature flags ---

@Composable
private fun BackendFlagsScreen(vm: BackendViewModel, modifier: Modifier) {
    val flags by vm.flags.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    LaunchedEffect(Unit) { vm.loadFlags() }
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Feature flags", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(flags, onRetry = vm::loadFlags) { list ->
            if (list.isEmpty()) Text("No flags configured.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            else LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                items(list, key = { it.key }) { FlagRow(it, vm) }
            }
        }
    }
}

@Composable
private fun FlagRow(flag: FeatureFlag, vm: BackendViewModel) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(flag.key, style = MaterialTheme.typography.titleSmall, color = cc.heading, fontWeight = FontWeight.SemiBold)
                flag.description?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.muted) }
            }
            Switch(checked = flag.enabled, onCheckedChange = { vm.toggleFlag(flag.key, it) })
        }
    }
}

// --- Login logs ---

@Composable
private fun BackendLoginLogsScreen(vm: BackendViewModel, modifier: Modifier) {
    val logs by vm.loginLogs.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    LaunchedEffect(Unit) { vm.loadLoginLogs() }
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Login logs", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(logs, onRetry = vm::loadLoginLogs) { list ->
            if (list.isEmpty()) Text("No login logs.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            else LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                items(list, key = { it.id }) { LogRow(it) }
            }
        }
    }
}

@Composable
private fun LogRow(l: LoginLog) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(l.name ?: "User", style = MaterialTheme.typography.bodyMedium, color = cc.heading)
                Text(listOfNotNull(l.role, l.ip, l.device, fmtDt(l.createdAt)).joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall, color = cc.muted)
            }
            Text(if (l.success) "✓" else "✗", style = MaterialTheme.typography.titleMedium,
                color = if (l.success) cc.success else cc.danger)
        }
    }
}

// --- Payments ---

@Composable
private fun BackendPaymentsScreen(vm: BackendViewModel, modifier: Modifier) {
    val payments by vm.payments.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    LaunchedEffect(Unit) { vm.loadPayments() }
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Payments", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(payments, onRetry = vm::loadPayments) { list ->
            if (list.isEmpty()) Text("No payments.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            else LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                items(list, key = { it.id }) { PaymentRow(it) }
            }
        }
    }
}

@Composable
private fun PaymentRow(p: PlatformPayment) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("৳ ${p.amount.toLong()}", style = MaterialTheme.typography.titleMedium, color = cc.heading, fontWeight = FontWeight.SemiBold)
                Text(listOfNotNull(p.orgName, p.gateway, fmtDt(p.createdAt)).joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall, color = cc.muted)
            }
            Text(p.status ?: "—", style = MaterialTheme.typography.bodySmall,
                color = if (p.status == "completed" || p.status == "success") cc.success else cc.muted)
        }
    }
}

// --- Audit ---

@Composable
private fun BackendAuditScreen(vm: BackendViewModel, modifier: Modifier) {
    val audit by vm.audit.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    LaunchedEffect(Unit) { vm.loadAudit() }
    Column(modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        Text("Audit log", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(audit, onRetry = vm::loadAudit) { list ->
            if (list.isEmpty()) Text("No audit entries.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            else LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                items(list, key = { it.id }) { AuditRow(it) }
            }
        }
    }
}

@Composable
private fun AuditRow(a: AuditEntry) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Text(a.action ?: "Action", style = MaterialTheme.typography.titleSmall, color = cc.heading, fontWeight = FontWeight.SemiBold)
        Text(listOfNotNull(a.actor, a.role, a.ip, fmtDt(a.createdAt)).joinToString(" · "),
            style = MaterialTheme.typography.bodySmall, color = cc.muted)
        a.detail?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.text) }
    }
}

// --- System Status ---

@Composable
private fun BackendStatusScreen(vm: BackendViewModel, modifier: Modifier) {
    val health by vm.health.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    LaunchedEffect(Unit) { vm.loadHealth() }
    Column(
        modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(CcSpacing.lg),
        verticalArrangement = Arrangement.spacedBy(CcSpacing.md),
    ) {
        Text("System status", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(health, onRetry = vm::loadHealth) { h ->
            StatusRow("Overall", if (h.ok) "healthy" else "degraded", h.ok, cc)
            HorizontalDivider()
            Text("Services", style = MaterialTheme.typography.titleMedium, color = cc.heading)
            StatusRow("Database", h.db, h.db == "up", cc)
            StatusRow("Redis", h.redis, h.redis == "up" || h.redis == "optional", cc)
            HorizontalDivider()
            Text("Uptime", style = MaterialTheme.typography.titleMedium, color = cc.heading)
            CcCard(Modifier.fillMaxWidth()) {
                val s = h.uptimeSec
                val hrs = s / 3600; val mins = (s % 3600) / 60
                Text(
                    if (hrs > 0) "$hrs h $mins min" else "$mins min",
                    style = MaterialTheme.typography.titleLarge,
                    color = cc.primary,
                )
                Text("since last restart", style = MaterialTheme.typography.bodySmall, color = cc.muted)
            }
            HorizontalDivider()
            Text("Record counts", style = MaterialTheme.typography.titleMedium, color = cc.heading)
            Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                Tile("Patients", h.counts.patients.toString(), Modifier.weight(1f))
                Tile("Users", h.counts.users.toString(), Modifier.weight(1f))
            }
            Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                Tile("Prescriptions", h.counts.prescriptions.toString(), Modifier.weight(1f))
                Tile("Drugs", h.counts.drugs.toString(), Modifier.weight(1f))
            }
            if (!h.integrations.isNullOrEmpty()) {
                HorizontalDivider()
                Text("Integrations", style = MaterialTheme.typography.titleMedium, color = cc.heading)
                h.integrations!!.forEach { (name, ok) -> StatusRow(name, if (ok) "connected" else "down", ok, cc) }
            }
        }
    }
}

@Composable
private fun StatusRow(label: String, value: String, ok: Boolean, cc: CcColors) {
    Row(
        Modifier.fillMaxWidth().padding(vertical = CcSpacing.xs),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(label, style = MaterialTheme.typography.bodyMedium, color = cc.text)
        Box(contentAlignment = Alignment.CenterEnd) {
            Text(
                value,
                style = MaterialTheme.typography.bodySmall,
                color = if (ok) cc.success else cc.danger,
                fontWeight = FontWeight.SemiBold,
            )
        }
    }
}
