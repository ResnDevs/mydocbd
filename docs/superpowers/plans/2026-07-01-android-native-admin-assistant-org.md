# Native Android Rebuild — Phase 2B: Admin + Assistant + Org Navigation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Apply the same navigation fix already proven in Doctor (Phase 1) and Patient (Phase 2A) to the remaining three staff-facing portals — Admin, Assistant, Org. Replace fake `when(route)` routing with real Jetpack Navigation Compose in all three shells, fixing the dead back button/gesture there too. Visual polish (avatars/pills) is explicitly **out of scope** for this round — this plan is scoped tightly to the navigation fix, which is the original and most-repeated complaint.

**Architecture:** Same pattern as `DoctorShell.kt`/`PatientShell.kt` — one `NavController` per portal, `popUpTo(startDestination) { saveState = true } / launchSingleTop / restoreState` for tab switches. Admin and Assistant each have a "More" sub-hub (mirroring Doctor's structure) — sub-routes reached from More highlight the "more" tab via a `moreSubRoutes` set check, simpler than Doctor's `parentTabFor` since none of these three have optional-argument routes. Org has one pseudo-sub-route (`add_doctor`, reached from the Doctors tab) that highlights "doctors" when active.

**Tech Stack:** Jetpack Navigation Compose (already proven in Phases 1 and 2A).

**Scope note:** This plan touches only `feature:admin`, `feature:assistant`, `feature:org` — specifically only each portal's `*Shell.kt` file (plus one `build.gradle.kts` line each). No screen composables are modified. `OrgShell.kt` uniquely contains its screen composables in the same file as the shell — only the `OrgShell` function itself is replaced; everything else in that file (`OrgOverviewScreen`, `OrgDoctorsScreen`, `OrgAddDoctorScreen`, `OrgBillingScreen`, and their helpers) stays untouched.

---

### Task 1: Add navigation-compose dependency to all three modules

**Files:**
- Modify: `android/connected-care-native/feature/admin/build.gradle.kts`
- Modify: `android/connected-care-native/feature/assistant/build.gradle.kts`
- Modify: `android/connected-care-native/feature/org/build.gradle.kts`

None of these three currently depend on `navigation-compose` (only `hilt-navigation-compose`, which is a different library — the Hilt/Navigation Compose integration, not Navigation Compose itself).

- [ ] **Step 1: Check each file's current dependency block**

Run: `cd "android/connected-care-native" && grep -n "hilt.navigation.compose" feature/admin/build.gradle.kts feature/assistant/build.gradle.kts feature/org/build.gradle.kts`

Expected: one match per file, confirming `implementation(libs.hilt.navigation.compose)` is present in each (this is the line to add `implementation(libs.navigation.compose)` near, not to confuse with it).

- [ ] **Step 2: Add the dependency to feature/admin/build.gradle.kts**

Find:
```kotlin
    implementation(libs.hilt.android)
    ksp(libs.hilt.compiler)
    implementation(libs.hilt.navigation.compose)
```
Replace with:
```kotlin
    implementation(libs.hilt.android)
    ksp(libs.hilt.compiler)
    implementation(libs.hilt.navigation.compose)
    implementation(libs.navigation.compose)
```

- [ ] **Step 3: Add the dependency to feature/assistant/build.gradle.kts**

Same find/replace as Step 2, applied to `feature/assistant/build.gradle.kts`.

- [ ] **Step 4: Add the dependency to feature/org/build.gradle.kts**

Same find/replace as Step 2, applied to `feature/org/build.gradle.kts`.

- [ ] **Step 5: Verify all three modules resolve**

Run: `cd "android/connected-care-native" && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :feature:admin:dependencies :feature:assistant:dependencies :feature:org:dependencies --configuration debugRuntimeClasspath -q | grep navigation-compose`

Expected: three lines, each containing `androidx.navigation:navigation-compose:2.8.5` (one per module's dependency tree).

- [ ] **Step 6: Commit**

```bash
cd "android/connected-care-native" && git add feature/admin/build.gradle.kts feature/assistant/build.gradle.kts feature/org/build.gradle.kts
git commit -m "chore(android-native): add navigation-compose to feature:admin, feature:assistant, feature:org"
```

---

### Task 2: Real navigation in AdminShell

**Files:**
- Modify: `android/connected-care-native/feature/admin/src/main/java/health/connectedcare/app/feature/admin/AdminShell.kt`

- [ ] **Step 1: Rewrite the file**

Replace the full contents of `feature/admin/src/main/java/health/connectedcare/app/feature/admin/AdminShell.kt` with:

```kotlin
package health.connectedcare.app.feature.admin

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.MedicalServices
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material3.windowsizeclass.WindowWidthSizeClass
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.platform.LocalConfiguration
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import health.connectedcare.app.ui.shell.NavItem
import health.connectedcare.app.ui.shell.PortalScaffold

private object AdminRoutes {
    const val HOME = "home"
    const val PATIENTS = "patients"
    const val DOCTORS = "doctors"
    const val VISITS = "visits"
    const val MORE = "more"
    const val ANALYTICS = "analytics"
    const val STAFF = "staff"
    const val CHAMBERS = "chambers"
    const val DRUGS = "drugs"
    const val PAYMENTS = "payments"
    const val AUDIT = "audit"
    const val MESSAGES = "messages"
    const val PRESCRIPTIONS = "prescriptions"
    const val LOGINLOGS = "loginlogs"
    const val BLOOD = "blood"
    const val BILLING = "billing"
    const val SETTINGS = "settings"
    const val FAQ = "faq"
}

private val moreSubRoutes = setOf(
    AdminRoutes.ANALYTICS, AdminRoutes.STAFF, AdminRoutes.CHAMBERS, AdminRoutes.DRUGS,
    AdminRoutes.PAYMENTS, AdminRoutes.AUDIT, AdminRoutes.MESSAGES, AdminRoutes.PRESCRIPTIONS,
    AdminRoutes.LOGINLOGS, AdminRoutes.BLOOD, AdminRoutes.BILLING, AdminRoutes.SETTINGS, AdminRoutes.FAQ,
)

private val tabs = listOf(
    NavItem(AdminRoutes.HOME, "Home", Icons.Filled.Dashboard),
    NavItem(AdminRoutes.PATIENTS, "Patients", Icons.Filled.Groups),
    NavItem(AdminRoutes.DOCTORS, "Doctors", Icons.Filled.MedicalServices),
    NavItem(AdminRoutes.VISITS, "Visits", Icons.Filled.CalendarMonth),
    NavItem(AdminRoutes.MORE, "More", Icons.Filled.MoreHoriz),
)

@Composable
fun AdminShell(onLogout: () -> Unit) {
    val vm: AdminViewModel = hiltViewModel()
    val navController = rememberNavController()
    val widthDp = LocalConfiguration.current.screenWidthDp
    val sizeClass = if (widthDp < 600) WindowWidthSizeClass.Compact else WindowWidthSizeClass.Medium

    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route ?: AdminRoutes.HOME
    val selectedTab = if (currentRoute in moreSubRoutes) AdminRoutes.MORE else currentRoute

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
        NavHost(navController = navController, startDestination = AdminRoutes.HOME) {
            composable(AdminRoutes.HOME) { AdminHomeScreen(vm, inner) }
            composable(AdminRoutes.PATIENTS) { AdminPatientsScreen(vm, inner) }
            composable(AdminRoutes.DOCTORS) { AdminDoctorsScreen(vm, inner) }
            composable(AdminRoutes.VISITS) { AdminVisitsScreen(vm, inner) }
            composable(AdminRoutes.MORE) { AdminMoreScreen(onLogout, onNav = { navController.navigate(it) }, inner) }
            composable(AdminRoutes.ANALYTICS) { AdminAnalyticsScreen(vm, inner) }
            composable(AdminRoutes.STAFF) { AdminStaffScreen(vm, inner) }
            composable(AdminRoutes.CHAMBERS) { AdminChambersScreen(vm, inner) }
            composable(AdminRoutes.DRUGS) { AdminDrugsScreen(vm, inner) }
            composable(AdminRoutes.PAYMENTS) { AdminPaymentsScreen(vm, inner) }
            composable(AdminRoutes.AUDIT) { AdminAuditScreen(vm, inner) }
            composable(AdminRoutes.MESSAGES) { AdminMessagesScreen(vm, inner) }
            composable(AdminRoutes.PRESCRIPTIONS) { AdminPrescriptionsScreen(vm, inner) }
            composable(AdminRoutes.LOGINLOGS) { AdminLoginLogsScreen(vm, inner) }
            composable(AdminRoutes.BLOOD) { AdminBloodScreen(vm, inner) }
            composable(AdminRoutes.BILLING) { AdminBillingScreen(vm, inner) }
            composable(AdminRoutes.SETTINGS) { AdminSettingsScreen(vm, inner) }
            composable(AdminRoutes.FAQ) { AdminFaqScreen(inner) }
        }
    }
}
```

- [ ] **Step 2: Compile**

Run: `cd "android/connected-care-native" && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :feature:admin:compileDebugKotlin :app:compileDebugKotlin --continue -q`

Expected: no output (clean build).

- [ ] **Step 3: Commit**

```bash
cd "android/connected-care-native" && git add feature/admin/src/main/java/health/connectedcare/app/feature/admin/AdminShell.kt
git commit -m "feat(android-native): real Navigation Compose in Admin portal, fixes dead back button/gesture"
```

---

### Task 3: Real navigation in AssistantShell

**Files:**
- Modify: `android/connected-care-native/feature/assistant/src/main/java/health/connectedcare/app/feature/assistant/AssistantShell.kt`

- [ ] **Step 1: Rewrite the file**

Replace the full contents of `feature/assistant/src/main/java/health/connectedcare/app/feature/assistant/AssistantShell.kt` with:

```kotlin
package health.connectedcare.app.feature.assistant

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.List
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material3.windowsizeclass.WindowWidthSizeClass
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.platform.LocalConfiguration
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import health.connectedcare.app.ui.shell.NavItem
import health.connectedcare.app.ui.shell.PortalScaffold

private object AssistantRoutes {
    const val HOME = "home"
    const val QUEUE = "queue"
    const val PATIENTS = "patients"
    const val REGISTER = "register"
    const val VISITS = "visits"
    const val MORE = "more"
    const val BILLING = "billing"
    const val SETTINGS = "settings"
    const val FAQ = "faq"
}

private val moreSubRoutes = setOf(AssistantRoutes.BILLING, AssistantRoutes.SETTINGS, AssistantRoutes.FAQ)

private val tabs = listOf(
    NavItem(AssistantRoutes.HOME, "Home", Icons.Filled.Dashboard),
    NavItem(AssistantRoutes.QUEUE, "Queue", Icons.AutoMirrored.Filled.List),
    NavItem(AssistantRoutes.PATIENTS, "Patients", Icons.Filled.Groups),
    NavItem(AssistantRoutes.REGISTER, "Register", Icons.Filled.PersonAdd),
    NavItem(AssistantRoutes.VISITS, "Visits", Icons.Filled.CalendarMonth),
    NavItem(AssistantRoutes.MORE, "More", Icons.Filled.MoreHoriz),
)

@Composable
fun AssistantShell(onLogout: () -> Unit) {
    val vm: AssistantViewModel = hiltViewModel()
    val navController = rememberNavController()
    val widthDp = LocalConfiguration.current.screenWidthDp
    val sizeClass = if (widthDp < 600) WindowWidthSizeClass.Compact else WindowWidthSizeClass.Medium

    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route ?: AssistantRoutes.HOME
    val selectedTab = if (currentRoute in moreSubRoutes) AssistantRoutes.MORE else currentRoute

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
        NavHost(navController = navController, startDestination = AssistantRoutes.HOME) {
            composable(AssistantRoutes.HOME) { AssistantHomeScreen(vm, inner) }
            composable(AssistantRoutes.QUEUE) { AssistantQueueScreen(vm, inner) }
            composable(AssistantRoutes.PATIENTS) { AssistantPatientsScreen(vm, inner) }
            composable(AssistantRoutes.REGISTER) { RegisterPatientScreen(vm, inner) }
            composable(AssistantRoutes.VISITS) { AssistantVisitsScreen(vm, inner) }
            composable(AssistantRoutes.MORE) { AssistantMoreScreen(vm, onLogout, onNav = { navController.navigate(it) }, inner) }
            composable(AssistantRoutes.BILLING) { AssistantBillingScreen(vm, inner) }
            composable(AssistantRoutes.SETTINGS) { AssistantSettingsScreen(vm, inner) }
            composable(AssistantRoutes.FAQ) { AssistantFaqScreen(inner) }
        }
    }
}
```

- [ ] **Step 2: Compile**

Run: `cd "android/connected-care-native" && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :feature:assistant:compileDebugKotlin :app:compileDebugKotlin --continue -q`

Expected: no output (clean build).

- [ ] **Step 3: Commit**

```bash
cd "android/connected-care-native" && git add feature/assistant/src/main/java/health/connectedcare/app/feature/assistant/AssistantShell.kt
git commit -m "feat(android-native): real Navigation Compose in Assistant portal, fixes dead back button/gesture"
```

---

### Task 4: Real navigation in OrgShell

**Files:**
- Modify: `android/connected-care-native/feature/org/src/main/java/health/connectedcare/app/feature/org/OrgShell.kt`

`OrgShell.kt` is structured differently from the other three shells: it contains the shell function AND all of Org's screen composables (`OrgOverviewScreen`, `OrgDoctorsScreen`, `OrgAddDoctorScreen`, `OrgBillingScreen`, and small helpers) in the same file. This task replaces **only the imports block and the `OrgShell` function itself** — everything from `OrgOverviewScreen` onward stays untouched.

- [ ] **Step 1: Add navigation imports**

At the top of `feature/org/src/main/java/health/connectedcare/app/feature/org/OrgShell.kt`, find the existing import block (it starts with `import androidx.compose.foundation.layout.Arrangement` and ends with `import health.connectedcare.app.ui.shell.PortalScaffold`). Add these five imports to it — the exact position doesn't matter as long as they're grouped with the other `androidx.hilt`/`androidx.navigation`-adjacent imports; do NOT remove any existing import (this file's screen composables below `OrgShell` still use `rememberSaveable`, `mutableStateOf`, `setValue`, `Modifier`, etc.):

```kotlin
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
```

- [ ] **Step 2: Replace only the OrgShell function**

Find (this is the entire current `OrgShell` function — stop exactly at its closing `}`, do not touch anything after it):

```kotlin
@Composable
fun OrgShell(onLogout: () -> Unit) {
    val vm: OrgViewModel = hiltViewModel()
    var route by rememberSaveable { mutableStateOf("overview") }
    val widthDp = LocalConfiguration.current.screenWidthDp
    val sizeClass = if (widthDp < 600) WindowWidthSizeClass.Compact else WindowWidthSizeClass.Medium

    if (route == "add_doctor") {
        PortalScaffold(tabs, "doctors", { route = it }, sizeClass) { inner ->
            OrgAddDoctorScreen(vm, onDone = { route = "doctors" }, inner)
        }
        return
    }

    PortalScaffold(tabs, route, { route = it }, sizeClass) { inner ->
        when (route) {
            "overview" -> OrgOverviewScreen(vm, onLogout, inner)
            "doctors" -> OrgDoctorsScreen(vm, onAdd = { route = "add_doctor" }, inner)
            "billing" -> OrgBillingScreen(vm, inner)
        }
    }
}
```

Replace with:

```kotlin
private object OrgRoutes {
    const val OVERVIEW = "overview"
    const val DOCTORS = "doctors"
    const val BILLING = "billing"
    const val ADD_DOCTOR = "add_doctor"
}

@Composable
fun OrgShell(onLogout: () -> Unit) {
    val vm: OrgViewModel = hiltViewModel()
    val navController = rememberNavController()
    val widthDp = LocalConfiguration.current.screenWidthDp
    val sizeClass = if (widthDp < 600) WindowWidthSizeClass.Compact else WindowWidthSizeClass.Medium

    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route ?: OrgRoutes.OVERVIEW
    val selectedTab = if (currentRoute == OrgRoutes.ADD_DOCTOR) OrgRoutes.DOCTORS else currentRoute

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
        NavHost(navController = navController, startDestination = OrgRoutes.OVERVIEW) {
            composable(OrgRoutes.OVERVIEW) { OrgOverviewScreen(vm, onLogout, inner) }
            composable(OrgRoutes.DOCTORS) { OrgDoctorsScreen(vm, onAdd = { navController.navigate(OrgRoutes.ADD_DOCTOR) }, inner) }
            composable(OrgRoutes.BILLING) { OrgBillingScreen(vm, inner) }
            composable(OrgRoutes.ADD_DOCTOR) { OrgAddDoctorScreen(vm, onDone = { navController.popBackStack() }, inner) }
        }
    }
}
```

Note: `onDone` now pops the back stack (real "go back to where I came from") instead of hardcoding a jump to `"doctors"` — the same kind of improvement already made to Doctor's prescribe screen in Phase 1.

- [ ] **Step 3: Compile**

Run: `cd "android/connected-care-native" && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :feature:org:compileDebugKotlin :app:compileDebugKotlin --continue -q`

Expected: no output (clean build). If it fails on an unresolved `rememberSaveable`/`mutableStateOf`/`setValue`/similar symbol used later in the file (by `OrgAddDoctorScreen`, `DoctorRow`, etc.), you removed an import that was still needed — re-check Step 1's instruction to add, not replace, the import block.

- [ ] **Step 4: Commit**

```bash
cd "android/connected-care-native" && git add feature/org/src/main/java/health/connectedcare/app/feature/org/OrgShell.kt
git commit -m "feat(android-native): real Navigation Compose in Org portal, fixes dead back button/gesture"
```

---

### Task 5: Full compile, unit tests, and manual verification

**Files:** none (verification only)

- [ ] **Step 1: Compile every module**

Run: `cd "android/connected-care-native" && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew clean compileDebugKotlin --continue -q`

Expected: no output (clean build across all modules).

- [ ] **Step 2: Run existing unit tests**

Run: `cd "android/connected-care-native" && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew testDebugUnitTest --continue -q`

Expected: no output (all passing).

- [ ] **Step 3: Build a debug APK for manual verification**

Run: `cd "android/connected-care-native" && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :app:assembleDebug -q`

Copy the resulting APK to `releases/Connected-Care-Native-debug.apk`, matching the convention from Phases 1 and 2A.

- [ ] **Step 4: Manual verification checklist** (for whoever installs the APK)

Using the demo accounts (all `demo1234`): Admin `01710000002`, Assistant `01816552091`, Org owner `01710000001`.

1. **Admin**: walk every tab (Home, Patients, Doctors, Visits, More) and every one of the 13 More sub-screens (Analytics, Staff, Chambers, Drugs, Payments, Audit, Messages, Prescriptions, Login logs, Blood, Billing, Settings, FAQ) — back button/gesture returns to the correct previous screen from every one.
2. **Assistant**: walk every tab (Home, Queue, Patients, Register, Visits, More) and every More sub-screen (Billing, Settings, FAQ) — same back-navigation check.
3. **Org**: walk every tab (Overview, Doctors, Billing). From Doctors, tap "+ Add" to reach the add-doctor form, then press back — confirm it returns to the Doctors list (not exits the app).
4. Confirm the bottom nav's active tab is correctly highlighted after navigating into any sub-screen (should show the parent tab highlighted, e.g. "More" stays highlighted while viewing Admin's Analytics screen).

- [ ] **Step 5: Push**

Follow the same worktree-merge-to-main flow as Phases 1 and 2A: full-implementation code review, then `superpowers:finishing-a-development-branch`.
