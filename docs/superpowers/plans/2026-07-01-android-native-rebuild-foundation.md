# Native Android Rebuild — Phase 1: Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the fake `when(route)` routing in the Doctor portal with real Jetpack Navigation Compose (fixes the dead back button/gesture), force the app to light theme only, add three reusable design-system components (`CcAvatar`, `CcStatusPill`, `CcStatTile`), brand the bottom nav/rail with each portal's accent color, fix the "Create patient account" wording, and apply all of the above throughout the Doctor portal as the reference implementation other portals will follow in later phases.

**Architecture:** `DoctorShell.kt` becomes a `NavHost` owner instead of a `when(route)` switch — one `NavController` per portal instance, bottom-nav taps use the standard `popUpTo(startDestination) { saveState = true } / launchSingleTop / restoreState` pattern, sub-screens (billing, settings, FAQ, AI chat, prescribe) become real destinations with their own back-stack entries. `DoctorShell`'s public signature (`@Composable fun DoctorShell(onLogout: () -> Unit)`) does not change, so nothing outside `feature:doctor` needs to change.

**Tech Stack:** Jetpack Navigation Compose (`androidx.navigation:navigation-compose:2.8.5`, already in the version catalog as `libs.navigation.compose`), existing Compose/Material3/Hilt stack.

**Scope note:** This plan touches only `core:designsystem`, `core:ui`, `feature:site` (one string), and `feature:doctor`. Other portals (Admin, Assistant, Org, Backend, Patient) keep their current `when(route)` routing and bare visuals until their own phase — this plan proves the pattern on Doctor first, per the design spec.

---

### Task 1: Add navigation-compose dependency to feature:doctor

**Files:**
- Modify: `android/connected-care-native/feature/doctor/build.gradle.kts`

- [ ] **Step 1: Add the dependency**

In `android/connected-care-native/feature/doctor/build.gradle.kts`, find:

```kotlin
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.activity.compose)
    implementation(libs.hilt.android)
```

Replace with:

```kotlin
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.activity.compose)
    implementation(libs.navigation.compose)
    implementation(libs.hilt.android)
```

- [ ] **Step 2: Verify the module resolves**

Run: `cd "android/connected-care-native" && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :feature:doctor:dependencies --configuration debugRuntimeClasspath -q | grep navigation-compose`

Expected: a line containing `androidx.navigation:navigation-compose:2.8.5`

- [ ] **Step 3: Commit**

```bash
cd "android/connected-care-native" && git add feature/doctor/build.gradle.kts
git commit -m "chore(android-native): add navigation-compose to feature:doctor"
```

---

### Task 2: Force light theme only

**Files:**
- Modify: `android/connected-care-native/core/designsystem/src/main/java/health/connectedcare/app/designsystem/theme/CcTheme.kt`
- Modify: `android/connected-care-native/core/designsystem/src/main/java/health/connectedcare/app/designsystem/theme/CcColor.kt`

- [ ] **Step 1: Confirm no other caller passes `dark:` to CcTheme**

Run: `cd "android/connected-care-native" && grep -rn "CcTheme(" --include="*.kt" . | grep -v /build/`

Expected: only one call site, in `app/src/main/java/health/connectedcare/app/RootNavHost.kt`, reading `CcTheme(portal = portal) {`. It does not pass `dark:`, so removing that parameter is safe.

- [ ] **Step 2: Rewrite CcTheme.kt to drop dark-mode support**

Replace the full contents of `core/designsystem/src/main/java/health/connectedcare/app/designsystem/theme/CcTheme.kt` with:

```kotlin
package health.connectedcare.app.designsystem.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.Color

/**
 * App theme. [portal] selects the accent (per-portal primary). Light theme only, always —
 * the app does not follow the system dark-mode setting.
 * Exposes brand tokens via [LocalCcColors] and the accent via [LocalPortalAccent].
 */
@Composable
fun CcTheme(
    portal: Portal = Portal.PUBLIC,
    content: @Composable () -> Unit,
) {
    val cc = CcLight
    val accent = accentFor(portal)
    val scheme = lightColorScheme(
        primary = accent.primary,
        onPrimary = Color.White,
        background = cc.bg,
        onBackground = cc.text,
        surface = cc.bg,
        onSurface = cc.text,
        error = cc.danger,
        outline = cc.border,
    )
    CompositionLocalProvider(
        LocalCcColors provides cc,
        LocalPortalAccent provides accent,
    ) {
        MaterialTheme(
            colorScheme = scheme,
            typography = CcTypography,
            content = content,
        )
    }
}
```

- [ ] **Step 3: Remove the now-unused CcDark palette**

In `core/designsystem/src/main/java/health/connectedcare/app/designsystem/theme/CcColor.kt`, delete the entire `val CcDark = CcColors(...)` block (lines 46–64 — everything from `val CcDark = CcColors(` through its closing `)`). Leave `CcColors` (the data class) and `CcLight` untouched.

- [ ] **Step 4: Confirm CcDark has no remaining references**

Run: `cd "android/connected-care-native" && grep -rn "CcDark" --include="*.kt" . | grep -v /build/`

Expected: no output.

- [ ] **Step 5: Compile the design system module**

Run: `cd "android/connected-care-native" && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :core:designsystem:compileDebugKotlin :app:compileDebugKotlin --continue -q`

Expected: no output (clean build). If `:app:compileDebugKotlin` fails on a `dark:` argument, find that call site and remove the argument — per Step 1 there should be none.

- [ ] **Step 6: Commit**

```bash
cd "android/connected-care-native" && git add core/designsystem/src/main/java/health/connectedcare/app/designsystem/theme/CcTheme.kt core/designsystem/src/main/java/health/connectedcare/app/designsystem/theme/CcColor.kt
git commit -m "feat(android-native): light theme only, drop dark-mode support"
```

---

### Task 3: Fix "Create patient account" wording

**Files:**
- Modify: `android/connected-care-native/feature/site/src/main/java/health/connectedcare/app/feature/site/LandingScreen.kt`

- [ ] **Step 1: Change the button label**

In `feature/site/src/main/java/health/connectedcare/app/feature/site/LandingScreen.kt`, find:

```kotlin
                CcButton("Create patient account", onCreateAccount, Modifier.fillMaxWidth(), variant = CcButtonVariant.SOFT, size = CcButtonSize.LG)
```

Replace with:

```kotlin
                CcButton("Create an account", onCreateAccount, Modifier.fillMaxWidth(), variant = CcButtonVariant.SOFT, size = CcButtonSize.LG)
```

- [ ] **Step 2: Verify no other "Create patient account" strings remain**

Run: `cd "android/connected-care-native" && grep -rn "Create patient account\|Create a Patients account" --include="*.kt" . | grep -v /build/`

Expected: no output.

- [ ] **Step 3: Commit**

```bash
cd "android/connected-care-native" && git add feature/site/src/main/java/health/connectedcare/app/feature/site/LandingScreen.kt
git commit -m "fix(android-native): landing screen says \"Create an account\", not patient-specific"
```

---

### Task 4: CcAvatar component

**Files:**
- Create: `android/connected-care-native/core/designsystem/src/main/java/health/connectedcare/app/designsystem/component/CcAvatar.kt`

- [ ] **Step 1: Write the component**

```kotlin
package health.connectedcare.app.designsystem.component

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import health.connectedcare.app.designsystem.theme.LocalCcColors

private data class AvatarPalette(val bg: Color, val fg: Color)

@Composable
private fun paletteFor(seed: String): AvatarPalette {
    val cc = LocalCcColors.current
    val ramps = listOf(
        AvatarPalette(cc.blue, Color(0xFF0C447C)),
        AvatarPalette(cc.mint, Color(0xFF085041)),
        AvatarPalette(cc.pink, Color(0xFF72243E)),
        AvatarPalette(cc.orange, Color(0xFF712B13)),
        AvatarPalette(cc.yellow, Color(0xFF633806)),
    )
    val index = ((seed.sumOf { it.code } % ramps.size) + ramps.size) % ramps.size
    return ramps[index]
}

private fun initialsOf(name: String): String {
    val parts = name.trim().split(" ").filter { it.isNotBlank() }
    return when {
        parts.isEmpty() -> "?"
        parts.size == 1 -> parts[0].take(2).uppercase()
        else -> (parts.first().take(1) + parts.last().take(1)).uppercase()
    }
}

/**
 * Colored initials circle. The color is deterministic per [name] (hash of the string), so the
 * same person always renders the same color across screens.
 */
@Composable
fun CcAvatar(name: String, modifier: Modifier = Modifier, size: Dp = 36.dp) {
    val palette = paletteFor(name)
    Box(
        modifier = modifier.size(size).background(palette.bg, CircleShape),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            initialsOf(name),
            style = MaterialTheme.typography.labelMedium,
            color = palette.fg,
            fontWeight = FontWeight.SemiBold,
        )
    }
}
```

- [ ] **Step 2: Compile**

Run: `cd "android/connected-care-native" && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :core:designsystem:compileDebugKotlin -q`

Expected: no output (clean build).

- [ ] **Step 3: Commit**

```bash
cd "android/connected-care-native" && git add core/designsystem/src/main/java/health/connectedcare/app/designsystem/component/CcAvatar.kt
git commit -m "feat(android-native): add CcAvatar initials-chip component"
```

---

### Task 5: CcStatusPill component

**Files:**
- Create: `android/connected-care-native/core/designsystem/src/main/java/health/connectedcare/app/designsystem/component/CcStatusPill.kt`

- [ ] **Step 1: Write the component**

```kotlin
package health.connectedcare.app.designsystem.component

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp

/**
 * Small tinted, rounded status badge — background is [color] at low opacity, text is the full
 * [color]. Replaces plain colored [Text] for statuses like "In room", "Active", "Confirmed".
 */
@Composable
fun CcStatusPill(text: String, color: Color, modifier: Modifier = Modifier) {
    Text(
        text,
        modifier = modifier
            .background(color.copy(alpha = 0.14f), RoundedCornerShape(20.dp))
            .padding(horizontal = 10.dp, vertical = 4.dp),
        style = MaterialTheme.typography.labelSmall,
        color = color,
        fontWeight = FontWeight.SemiBold,
    )
}
```

- [ ] **Step 2: Compile**

Run: `cd "android/connected-care-native" && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :core:designsystem:compileDebugKotlin -q`

Expected: no output (clean build).

- [ ] **Step 3: Commit**

```bash
cd "android/connected-care-native" && git add core/designsystem/src/main/java/health/connectedcare/app/designsystem/component/CcStatusPill.kt
git commit -m "feat(android-native): add CcStatusPill tinted status badge component"
```

---

### Task 6: CcStatTile component, consolidate Doctor's local StatTile

**Files:**
- Create: `android/connected-care-native/core/designsystem/src/main/java/health/connectedcare/app/designsystem/component/CcStatTile.kt`
- Modify: `android/connected-care-native/feature/doctor/src/main/java/health/connectedcare/app/feature/doctor/DoctorFeatureScreens.kt`

- [ ] **Step 1: Write the component**

```kotlin
package health.connectedcare.app.designsystem.component

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import health.connectedcare.app.designsystem.theme.CcShape
import health.connectedcare.app.designsystem.theme.CcSpacing
import health.connectedcare.app.designsystem.theme.LocalCcColors

/** Tinted (no border) metric tile — big value + small label, background = [LocalCcColors.bgSoft]. */
@Composable
fun CcStatTile(label: String, value: String, modifier: Modifier = Modifier) {
    val cc = LocalCcColors.current
    Column(
        modifier = modifier
            .background(cc.bgSoft, CcShape.card)
            .padding(CcSpacing.md),
    ) {
        Text(value, style = MaterialTheme.typography.headlineMedium, color = cc.primary, fontWeight = FontWeight.Bold)
        Text(label, style = MaterialTheme.typography.bodySmall, color = cc.muted)
    }
}
```

- [ ] **Step 2: Replace Doctor's local StatTile with CcStatTile**

In `feature/doctor/src/main/java/health/connectedcare/app/feature/doctor/DoctorFeatureScreens.kt`, add the import (alphabetical, next to the other `health.connectedcare.app.designsystem.component.*` imports):

```kotlin
import health.connectedcare.app.designsystem.component.CcStatTile
```

Find and delete this private composable entirely:

```kotlin
@Composable
private fun StatTile(label: String, value: String, modifier: Modifier = Modifier) {
    val cc = LocalCcColors.current
    CcCard(modifier) {
        Text(value, style = MaterialTheme.typography.headlineMedium, color = cc.primary, fontWeight = FontWeight.Bold)
        Text(label, style = MaterialTheme.typography.bodySmall, color = cc.muted)
    }
}
```

Find the three call sites in `DoctorAnalyticsScreen`:

```kotlin
                StatTile("Patients", data.totalPatients.toString(), Modifier.weight(1f))
                StatTile("Prescriptions", data.totalPrescriptions.toString(), Modifier.weight(1f))
                StatTile("Revenue (৳)", data.totalRevenueBdt.toLong().toString(), Modifier.weight(1f))
```

Replace with:

```kotlin
                CcStatTile("Patients", data.totalPatients.toString(), Modifier.weight(1f))
                CcStatTile("Prescriptions", data.totalPrescriptions.toString(), Modifier.weight(1f))
                CcStatTile("Revenue (৳)", data.totalRevenueBdt.toLong().toString(), Modifier.weight(1f))
```

- [ ] **Step 3: Compile**

Run: `cd "android/connected-care-native" && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :core:designsystem:compileDebugKotlin :feature:doctor:compileDebugKotlin --continue -q`

Expected: no output (clean build).

- [ ] **Step 4: Commit**

```bash
cd "android/connected-care-native" && git add core/designsystem/src/main/java/health/connectedcare/app/designsystem/component/CcStatTile.kt feature/doctor/src/main/java/health/connectedcare/app/feature/doctor/DoctorFeatureScreens.kt
git commit -m "feat(android-native): add CcStatTile, consolidate Doctor's duplicated StatTile"
```

---

### Task 7: Brand PortalScaffold with the portal accent

**Files:**
- Modify: `android/connected-care-native/core/ui/src/main/java/health/connectedcare/app/ui/shell/PortalScaffold.kt`

- [ ] **Step 1: Rewrite the file**

Replace the full contents of `core/ui/src/main/java/health/connectedcare/app/ui/shell/PortalScaffold.kt` with:

```kotlin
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
                                indicatorColor = accent.tintPrimary,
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
                            indicatorColor = accent.tintPrimary,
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
```

- [ ] **Step 2: Compile every module that uses PortalScaffold**

Run: `cd "android/connected-care-native" && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :core:ui:compileDebugKotlin :feature:doctor:compileDebugKotlin :feature:admin:compileDebugKotlin :feature:assistant:compileDebugKotlin :feature:org:compileDebugKotlin :feature:backend:compileDebugKotlin :feature:patient:compileDebugKotlin --continue -q`

Expected: no output (clean build) — this changes a shared component's imports/internals only, not its public API, so every caller keeps working unchanged.

- [ ] **Step 3: Commit**

```bash
cd "android/connected-care-native" && git add core/ui/src/main/java/health/connectedcare/app/ui/shell/PortalScaffold.kt
git commit -m "feat(android-native): brand bottom nav/rail with the portal accent color"
```

---

### Task 8: Real navigation in DoctorShell (fixes back button/gesture)

**Files:**
- Modify: `android/connected-care-native/feature/doctor/src/main/java/health/connectedcare/app/feature/doctor/DoctorShell.kt`

This is the core fix for "back button and gesture do nothing." The rewrite replaces the `var route by rememberSaveable { mutableStateOf(...) }` + `when(route)` pattern with a real `NavHost` and `NavController`, so Android's back button/gesture (wired automatically by `NavHost` to the activity's back dispatcher) now pops the correct screen instead of exiting the app or doing nothing.

- [ ] **Step 1: Rewrite the file**

Replace the full contents of `feature/doctor/src/main/java/health/connectedcare/app/feature/doctor/DoctorShell.kt` with:

```kotlin
package health.connectedcare.app.feature.doctor

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.List
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material3.windowsizeclass.WindowWidthSizeClass
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.platform.LocalConfiguration
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import health.connectedcare.app.ui.shell.NavItem
import health.connectedcare.app.ui.shell.PortalScaffold

private object DoctorRoutes {
    const val HOME = "home"
    const val QUEUE = "queue"
    const val PATIENTS = "patients"
    const val VISITS = "visits"
    const val MORE = "more"
    const val CHAMBERS = "chambers"
    const val FOLLOWUPS = "followups"
    const val ANALYTICS = "analytics"
    const val ASSISTANTS = "assistants"
    const val MESSAGES = "messages"
    const val PROFILE = "profile"
    const val BILLING = "billing"
    const val SETTINGS = "settings"
    const val FAQ = "faq"
    const val AICHAT = "aichat"
    const val PRESCRIBE = "prescribe"
}

private val tabs = listOf(
    NavItem(DoctorRoutes.HOME, "Home", Icons.Filled.Dashboard),
    NavItem(DoctorRoutes.QUEUE, "Queue", Icons.AutoMirrored.Filled.List),
    NavItem(DoctorRoutes.PATIENTS, "Patients", Icons.Filled.Groups),
    NavItem(DoctorRoutes.VISITS, "Visits", Icons.Filled.CalendarMonth),
    NavItem(DoctorRoutes.MORE, "More", Icons.Filled.MoreHoriz),
)

/** Sub-screens reached from "More" (and prescribe, reached from Queue) highlight their parent tab. */
private fun parentTabFor(route: String?): String = when (route) {
    DoctorRoutes.QUEUE, DoctorRoutes.PRESCRIBE -> DoctorRoutes.QUEUE
    DoctorRoutes.PATIENTS -> DoctorRoutes.PATIENTS
    DoctorRoutes.VISITS -> DoctorRoutes.VISITS
    DoctorRoutes.HOME -> DoctorRoutes.HOME
    else -> DoctorRoutes.MORE
}

@Composable
fun DoctorShell(onLogout: () -> Unit) {
    val vm: DoctorViewModel = hiltViewModel()
    val navController = rememberNavController()
    val widthDp = LocalConfiguration.current.screenWidthDp
    val sizeClass = if (widthDp < 600) WindowWidthSizeClass.Compact else WindowWidthSizeClass.Medium

    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route?.substringBefore("?")
    val selectedTab = parentTabFor(currentRoute)

    PortalScaffold(
        items = tabs,
        selectedRoute = selectedTab,
        onSelect = { route ->
            navController.navigate(route) {
                popUpTo(navController.graph.findStartDestination().id) { saveState = true }
                launchSingleTop = true
                restoreState = true
            }
        },
        widthSizeClass = sizeClass,
    ) { inner ->
        NavHost(navController = navController, startDestination = DoctorRoutes.HOME) {
            composable(DoctorRoutes.HOME) { DoctorHomeScreen(vm, inner) }
            composable(DoctorRoutes.QUEUE) {
                DoctorQueueScreen(
                    vm = vm,
                    onPrescribe = { pid ->
                        val target = if (pid != null) "${DoctorRoutes.PRESCRIBE}?patientId=$pid" else DoctorRoutes.PRESCRIBE
                        navController.navigate(target)
                    },
                    modifier = inner,
                )
            }
            composable(DoctorRoutes.PATIENTS) { DoctorPatientsScreen(vm, inner) }
            composable(DoctorRoutes.VISITS) { DoctorVisitsScreen(vm, inner) }
            composable(DoctorRoutes.MORE) {
                DoctorMoreScreen(
                    vm = vm,
                    onLogout = onLogout,
                    onNav = { sub -> navController.navigate(sub) },
                    modifier = inner,
                )
            }
            composable(DoctorRoutes.CHAMBERS) { DoctorChambersScreen(vm, inner) }
            composable(DoctorRoutes.FOLLOWUPS) { DoctorFollowUpsScreen(vm, inner) }
            composable(DoctorRoutes.ANALYTICS) { DoctorAnalyticsScreen(vm, inner) }
            composable(DoctorRoutes.ASSISTANTS) { DoctorAssistantsScreen(vm, inner) }
            composable(DoctorRoutes.MESSAGES) { DoctorMessagesScreen(vm, inner) }
            composable(DoctorRoutes.PROFILE) { DoctorProfileScreen(vm, inner) }
            composable(DoctorRoutes.BILLING) { DoctorBillingScreen(vm, inner) }
            composable(DoctorRoutes.SETTINGS) { DoctorSettingsScreen(vm, inner) }
            composable(DoctorRoutes.FAQ) { DoctorFaqScreen(vm, inner) }
            composable(DoctorRoutes.AICHAT) { DoctorAiChatScreen(vm, inner) }
            composable(
                route = "${DoctorRoutes.PRESCRIBE}?patientId={patientId}",
                arguments = listOf(
                    navArgument("patientId") {
                        type = NavType.StringType
                        nullable = true
                        defaultValue = null
                    },
                ),
            ) { entry ->
                DoctorPrescribeScreen(
                    patientId = entry.arguments?.getString("patientId"),
                    vm = vm,
                    onBack = { navController.popBackStack() },
                    modifier = inner,
                )
            }
        }
    }
}
```

- [ ] **Step 2: Compile**

Run: `cd "android/connected-care-native" && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :feature:doctor:compileDebugKotlin :app:compileDebugKotlin --continue -q`

Expected: no output (clean build).

- [ ] **Step 3: Manual verification on a device/emulator**

Run: `cd "android/connected-care-native" && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :app:installDebug` (requires a connected device or running emulator)

Then, signed in as the demo doctor (`01711042309` / `demo1234`):
1. Tap More → Settings. Press the system back button (or swipe back). Expected: returns to More, not to Home and not exiting the app.
2. From Queue, tap "Prescribe" on a waiting patient. Press back. Expected: returns to Queue with the same patient still showing (not reset to Home).
3. Tap More → AI assistant → send a message. Press back. Expected: returns to More.
4. Switch tabs Home → Patients → Visits → Home. Expected: each tab remembers its own scroll position when revisited (via `restoreState`/`saveState`).

- [ ] **Step 4: Commit**

```bash
cd "android/connected-care-native" && git add feature/doctor/src/main/java/health/connectedcare/app/feature/doctor/DoctorShell.kt
git commit -m "feat(android-native): real Navigation Compose in Doctor portal, fixes dead back button/gesture"
```

---

### Task 9: Avatars in the queue screens

**Files:**
- Modify: `android/connected-care-native/feature/doctor/src/main/java/health/connectedcare/app/feature/doctor/DoctorQueueScreen.kt`

- [ ] **Step 1: Add the import**

In `feature/doctor/src/main/java/health/connectedcare/app/feature/doctor/DoctorQueueScreen.kt`, add:

```kotlin
import health.connectedcare.app.designsystem.component.CcAvatar
```

- [ ] **Step 2: Add an avatar to the "now consulting" card**

Find:

```kotlin
                CcCard(Modifier.fillMaxWidth()) {
                    Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.md), verticalAlignment = Alignment.CenterVertically) {
                        cur.token?.let { tok ->
                            Text("#$tok", style = MaterialTheme.typography.titleMedium, color = cc.primary)
                        }
                        Column(Modifier.weight(1f)) {
```

Replace with:

```kotlin
                CcCard(Modifier.fillMaxWidth()) {
                    Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.md), verticalAlignment = Alignment.CenterVertically) {
                        CcAvatar(cur.name ?: "Patient")
                        cur.token?.let { tok ->
                            Text("#$tok", style = MaterialTheme.typography.titleMedium, color = cc.primary)
                        }
                        Column(Modifier.weight(1f)) {
```

- [ ] **Step 3: Add an avatar to WaitingRow**

Find:

```kotlin
@Composable
private fun WaitingRow(e: QueueEntry, onPrescribe: () -> Unit) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.md), verticalAlignment = Alignment.CenterVertically) {
            e.token?.let { tok -> Text("#$tok", style = MaterialTheme.typography.titleSmall, color = cc.primary) }
            Column(Modifier.weight(1f)) {
```

Replace with:

```kotlin
@Composable
private fun WaitingRow(e: QueueEntry, onPrescribe: () -> Unit) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.md), verticalAlignment = Alignment.CenterVertically) {
            CcAvatar(e.name ?: "Patient", size = 32.dp)
            e.token?.let { tok -> Text("#$tok", style = MaterialTheme.typography.titleSmall, color = cc.primary) }
            Column(Modifier.weight(1f)) {
```

- [ ] **Step 4: Add the `dp` import needed by `size = 32.dp`**

Add to the imports:

```kotlin
import androidx.compose.ui.unit.dp
```

- [ ] **Step 5: Compile**

Run: `cd "android/connected-care-native" && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :feature:doctor:compileDebugKotlin -q`

Expected: no output (clean build).

- [ ] **Step 6: Commit**

```bash
cd "android/connected-care-native" && git add feature/doctor/src/main/java/health/connectedcare/app/feature/doctor/DoctorQueueScreen.kt
git commit -m "feat(android-native): avatar chips in the Doctor queue screen"
```

---

### Task 10: Avatars and status pills in Home/Patients/Visits

**Files:**
- Modify: `android/connected-care-native/feature/doctor/src/main/java/health/connectedcare/app/feature/doctor/DoctorScreens.kt`

- [ ] **Step 1: Add imports**

In `feature/doctor/src/main/java/health/connectedcare/app/feature/doctor/DoctorScreens.kt`, this file does not currently import `Alignment` or `dp` (verified: neither symbol appears in the file today), so both are needed alongside the two new component imports. Add, in the existing alphabetical import block:

```kotlin
import androidx.compose.ui.Alignment
```

right after `import androidx.compose.ui.Modifier`, and:

```kotlin
import androidx.compose.ui.unit.dp
```

right after `import androidx.compose.ui.text.font.FontWeight`, and add these two next to the other `health.connectedcare.app.designsystem.component.*` imports:

```kotlin
import health.connectedcare.app.designsystem.component.CcAvatar
import health.connectedcare.app.designsystem.component.CcStatusPill
```

- [ ] **Step 2: Add an avatar to QueueRow (home dashboard preview)**

Find:

```kotlin
@Composable
private fun QueueRow(e: QueueEntry) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.md)) {
            e.token?.let { Text("#$it", style = MaterialTheme.typography.titleMedium, color = cc.primary) }
            Column {
                Text(e.name ?: "Patient", style = MaterialTheme.typography.bodyMedium, color = cc.heading)
                (e.initialDiagnosis ?: e.meta)?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.muted) }
            }
        }
    }
}
```

Replace with:

```kotlin
@Composable
private fun QueueRow(e: QueueEntry) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.md), verticalAlignment = Alignment.CenterVertically) {
            CcAvatar(e.name ?: "Patient", size = 32.dp)
            e.token?.let { Text("#$it", style = MaterialTheme.typography.titleMedium, color = cc.primary) }
            Column {
                Text(e.name ?: "Patient", style = MaterialTheme.typography.bodyMedium, color = cc.heading)
                (e.initialDiagnosis ?: e.meta)?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.muted) }
            }
        }
    }
}
```

- [ ] **Step 3: Add an avatar to PatientRow**

Find:

```kotlin
@Composable
private fun PatientRow(p: PatientListItem) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Text(p.name, style = MaterialTheme.typography.titleMedium, color = cc.heading, fontWeight = FontWeight.SemiBold)
        Text(
            listOfNotNull(p.age?.let { "Age $it" }, p.sex, p.blood?.let { "Blood $it" }, p.phone).joinToString(" · "),
            style = MaterialTheme.typography.bodySmall,
            color = cc.muted,
        )
    }
}
```

Replace with:

```kotlin
@Composable
private fun PatientRow(p: PatientListItem) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.md), verticalAlignment = Alignment.CenterVertically) {
            CcAvatar(p.name)
            Column {
                Text(p.name, style = MaterialTheme.typography.titleMedium, color = cc.heading, fontWeight = FontWeight.SemiBold)
                Text(
                    listOfNotNull(p.age?.let { "Age $it" }, p.sex, p.blood?.let { "Blood $it" }, p.phone).joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall,
                    color = cc.muted,
                )
            }
        }
    }
}
```

- [ ] **Step 4: Add an avatar and status pill to VisitRow**

Find:

```kotlin
@Composable
private fun VisitRow(a: DoctorAppointment, vm: DoctorViewModel) {
    val cc = LocalCcColors.current
    val context = LocalContext.current
    var joining by remember { mutableStateOf(false) }
    var joinError by remember { mutableStateOf<String?>(null) }
    CcCard(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Column(Modifier.weight(1f)) {
                Text(a.name ?: "Patient", style = MaterialTheme.typography.titleMedium, color = cc.heading)
                Text(
                    listOfNotNull(fmtTime(a.time), a.type, a.status).joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall,
                    color = cc.muted,
                )
                (a.initialDiagnosis ?: a.meta)?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.text) }
            }
```

Replace with:

```kotlin
@Composable
private fun VisitRow(a: DoctorAppointment, vm: DoctorViewModel) {
    val cc = LocalCcColors.current
    val context = LocalContext.current
    var joining by remember { mutableStateOf(false) }
    var joinError by remember { mutableStateOf<String?>(null) }
    CcCard(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(CcSpacing.md)) {
                CcAvatar(a.name ?: "Patient")
                Column {
                    Text(a.name ?: "Patient", style = MaterialTheme.typography.titleMedium, color = cc.heading)
                    Text(fmtTime(a.time), style = MaterialTheme.typography.bodySmall, color = cc.muted)
                    a.status?.let { status ->
                        val statusColor = when (status) {
                            "confirmed" -> cc.success
                            "pending" -> cc.orange
                            else -> cc.danger
                        }
                        CcStatusPill(status, statusColor)
                    }
                    (a.initialDiagnosis ?: a.meta)?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = cc.text) }
                }
            }
```

- [ ] **Step 5: Compile**

Run: `cd "android/connected-care-native" && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :feature:doctor:compileDebugKotlin -q`

Expected: no output (clean build).

- [ ] **Step 6: Commit**

```bash
cd "android/connected-care-native" && git add feature/doctor/src/main/java/health/connectedcare/app/feature/doctor/DoctorScreens.kt
git commit -m "feat(android-native): avatar chips + status pills in Doctor home/patients/visits"
```

---

### Task 11: Status pill for assistant active/inactive

**Files:**
- Modify: `android/connected-care-native/feature/doctor/src/main/java/health/connectedcare/app/feature/doctor/DoctorFeatureScreens.kt`

- [ ] **Step 1: Add the import**

Add, next to the other `health.connectedcare.app.designsystem.component.*` imports:

```kotlin
import health.connectedcare.app.designsystem.component.CcStatusPill
```

- [ ] **Step 2: Replace the plain-text active/inactive label**

Find, in `AssistantCard`:

```kotlin
            Text(if (a.active) "Active" else "Inactive",
                style = MaterialTheme.typography.bodySmall,
                color = if (a.active) cc.success else cc.muted)
```

Replace with:

```kotlin
            CcStatusPill(if (a.active) "Active" else "Inactive", if (a.active) cc.success else cc.muted)
```

- [ ] **Step 3: Compile**

Run: `cd "android/connected-care-native" && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :feature:doctor:compileDebugKotlin -q`

Expected: no output (clean build).

- [ ] **Step 4: Commit**

```bash
cd "android/connected-care-native" && git add feature/doctor/src/main/java/health/connectedcare/app/feature/doctor/DoctorFeatureScreens.kt
git commit -m "feat(android-native): status pill for assistant active/inactive"
```

---

### Task 12: Full project compile and push

**Files:** none (verification only)

- [ ] **Step 1: Compile every module**

Run: `cd "android/connected-care-native" && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew compileDebugKotlin --continue -q`

Expected: no output (clean build across all 9 feature modules + app + core modules).

- [ ] **Step 2: Full manual pass on the Doctor portal**

Using the demo doctor account (`01711042309` / `demo1234`), on a device/emulator with `./gradlew :app:installDebug`:
1. Confirm the whole app renders in light theme regardless of the device's system dark-mode setting.
2. Confirm the bottom nav's active tab icon/label is colored (not default Material purple/gray).
3. Walk every tab (Home, Queue, Patients, Visits, More) and every More sub-screen (Chambers, Follow-ups, Analytics, Assistants, Messages, Profile, Billing, Settings, FAQ, AI assistant) — back button/gesture returns to the correct previous screen from every one of them.
4. Confirm queue rows, patient rows, and visit rows show colored initials avatars.
5. Confirm appointment status shows as a colored pill, not plain text.
6. Confirm Analytics stat tiles have a tinted background (not a bordered white card).
7. From the landing screen (logged out), confirm the second button reads "Create an account".

- [ ] **Step 3: Push**

```bash
cd "/Users/m3air/Downloads/Cursor/Doctors Chamber" && git push origin main
```
