# Native Android Rebuild — Phase 2A: Patient Portal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Apply the same fix proven in Phase 1 (Foundation) to the Patient portal — replace fake `when(route)` routing in `PatientShell.kt` with real Jetpack Navigation Compose (fixes dead back button/gesture there too), and apply the `CcAvatar`/`CcStatusPill` design-system components for visual consistency with the now-rebuilt Doctor portal. Also closes one real patient-side feature gap: patients currently have no way to join a video consultation from their appointment card, even though the API already returns everything needed (`joinUrl`, `teleconsultProvider`) — the doctor side already has this (Phase 1), the patient side never did.

**Architecture:** `PatientShell.kt` becomes a `NavHost` owner exactly like `DoctorShell.kt` (Phase 1, Task 8) — but simpler: Patient has 6 flat tab destinations (home, appointments, medicines, history, profile, help) and no "More" sub-hub, no optional-argument routes. `PatientShell`'s public signature (`@Composable fun PatientShell(onLogout: () -> Unit)`) does not change.

**Tech Stack:** Jetpack Navigation Compose (already proven in Phase 1), existing `CustomTabs` helper (`core:common`) for opening the teleconsult `joinUrl` — same pattern as Doctor's teleconsult button, no new dependency beyond `navigation-compose` on `feature:patient`.

**Scope note:** This plan touches only `feature:patient`. `CcAvatar`/`CcStatusPill`/`CcStatTile` (Phase 1) and `CustomTabs` (pre-existing) are reused as-is, not modified.

---

### Task 1: Add navigation-compose dependency to feature:patient

**Files:**
- Modify: `android/connected-care-native/feature/patient/build.gradle.kts`

- [ ] **Step 1: Add the dependency**

In `android/connected-care-native/feature/patient/build.gradle.kts`, find:

```kotlin
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.hilt.android)
```

Replace with:

```kotlin
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.navigation.compose)
    implementation(libs.hilt.android)
```

- [ ] **Step 2: Verify the module resolves**

Run: `cd "android/connected-care-native" && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :feature:patient:dependencies --configuration debugRuntimeClasspath -q | grep navigation-compose`

Expected: a line containing `androidx.navigation:navigation-compose:2.8.5`

- [ ] **Step 3: Commit**

```bash
cd "android/connected-care-native" && git add feature/patient/build.gradle.kts
git commit -m "chore(android-native): add navigation-compose to feature:patient"
```

---

### Task 2: Real navigation in PatientShell (fixes back button/gesture there too)

**Files:**
- Modify: `android/connected-care-native/feature/patient/src/main/java/health/connectedcare/app/feature/patient/PatientShell.kt`

- [ ] **Step 1: Rewrite the file**

Replace the full contents of `feature/patient/src/main/java/health/connectedcare/app/feature/patient/PatientShell.kt` with:

```kotlin
package health.connectedcare.app.feature.patient

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.Help
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Medication
import androidx.compose.material.icons.filled.Person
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

private object PatientRoutes {
    const val HOME = "home"
    const val APPOINTMENTS = "appointments"
    const val MEDICINES = "medicines"
    const val HISTORY = "history"
    const val PROFILE = "profile"
    const val HELP = "help"
}

private val tabs = listOf(
    NavItem(PatientRoutes.HOME, "Home", Icons.Filled.Home),
    NavItem(PatientRoutes.APPOINTMENTS, "Visits", Icons.Filled.CalendarMonth),
    NavItem(PatientRoutes.MEDICINES, "Meds", Icons.Filled.Medication),
    NavItem(PatientRoutes.HISTORY, "History", Icons.Filled.History),
    NavItem(PatientRoutes.PROFILE, "Profile", Icons.Filled.Person),
    NavItem(PatientRoutes.HELP, "Help", Icons.Filled.Help),
)

@Composable
fun PatientShell(onLogout: () -> Unit) {
    val vm: PatientViewModel = hiltViewModel()
    val navController = rememberNavController()
    val widthDp = LocalConfiguration.current.screenWidthDp
    val sizeClass = if (widthDp < 600) WindowWidthSizeClass.Compact else WindowWidthSizeClass.Medium

    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route ?: PatientRoutes.HOME

    PortalScaffold(
        items = tabs,
        selectedRoute = currentRoute,
        onSelect = { route ->
            navController.navigate(route) {
                popUpTo(navController.graph.findStartDestination().id) { saveState = true }
                launchSingleTop = true
                restoreState = true
            }
        },
        widthSizeClass = sizeClass,
    ) { inner ->
        NavHost(navController = navController, startDestination = PatientRoutes.HOME) {
            composable(PatientRoutes.HOME) { PatientHomeScreen(vm, inner) }
            composable(PatientRoutes.APPOINTMENTS) { AppointmentsScreen(vm, inner) }
            composable(PatientRoutes.MEDICINES) { MedicinesScreen(vm, inner) }
            composable(PatientRoutes.HISTORY) { HistoryScreen(vm, inner) }
            composable(PatientRoutes.PROFILE) { ProfileScreen(vm, onLogout, inner) }
            composable(PatientRoutes.HELP) { PatientHelpScreen(inner) }
        }
    }
}
```

This uses the exact same `popUpTo(startDestination) { saveState = true } / launchSingleTop / restoreState` pattern as `DoctorShell.kt` (Phase 1), and derives `selectedRoute` from the real back stack instead of a separate `var route` — so the highlighted tab always matches what's actually on screen, and back button/gesture correctly pop through the stack.

- [ ] **Step 2: Compile**

Run: `cd "android/connected-care-native" && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :feature:patient:compileDebugKotlin :app:compileDebugKotlin --continue -q`

Expected: no output (clean build).

- [ ] **Step 3: Commit**

```bash
cd "android/connected-care-native" && git add feature/patient/src/main/java/health/connectedcare/app/feature/patient/PatientShell.kt
git commit -m "feat(android-native): real Navigation Compose in Patient portal, fixes dead back button/gesture"
```

---

### Task 3: Patient-side teleconsult join + status pill on appointments

**Files:**
- Modify: `android/connected-care-native/feature/patient/src/main/java/health/connectedcare/app/feature/patient/PatientScreens.kt`

The `Appointment` model (`core/model/.../Patient.kt`) already has `status: String?`, `type: String?`, `joinUrl: String?`, and `teleconsultProvider: String?` — the API already returns everything needed for a "Join video" button here, it was just never wired up on the patient side (Doctor's equivalent button was added in a prior session; patient's was not).

- [ ] **Step 1: Add imports**

In `feature/patient/src/main/java/health/connectedcare/app/feature/patient/PatientScreens.kt`, add:

```kotlin
import androidx.compose.ui.platform.LocalContext
import health.connectedcare.app.common.CustomTabs
import health.connectedcare.app.designsystem.component.CcButton
import health.connectedcare.app.designsystem.component.CcButtonSize
import health.connectedcare.app.designsystem.component.CcButtonVariant
import health.connectedcare.app.designsystem.component.CcStatusPill
```

(`CcCard` is already imported; `CcButton`/`CcButtonSize`/`CcButtonVariant` may not be — check the current import block before adding, to avoid a duplicate import if one already exists.)

- [ ] **Step 2: Rewrite AppointmentCard**

Find:

```kotlin
@Composable
private fun AppointmentCard(a: Appointment) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Text(fmtSlot(a.slotAt), style = MaterialTheme.typography.titleMedium, color = cc.heading)
        Text(
            listOfNotNull(a.chamber, a.type?.replaceFirstChar { it.uppercase() }).joinToString(" · "),
            style = MaterialTheme.typography.bodyMedium,
            color = cc.muted,
        )
        if (a.initialDiagnosis != null) {
            Text(a.initialDiagnosis!!, style = MaterialTheme.typography.bodySmall, color = cc.text)
        }
    }
}
```

Replace with:

```kotlin
@Composable
private fun AppointmentCard(a: Appointment) {
    val cc = LocalCcColors.current
    val context = LocalContext.current
    CcCard(Modifier.fillMaxWidth()) {
        Text(fmtSlot(a.slotAt), style = MaterialTheme.typography.titleMedium, color = cc.heading)
        Text(
            listOfNotNull(a.chamber, a.type?.replaceFirstChar { it.uppercase() }).joinToString(" · "),
            style = MaterialTheme.typography.bodyMedium,
            color = cc.muted,
        )
        a.status?.let { status ->
            val pillColor = when (status) {
                "confirmed" -> cc.success
                "pending" -> cc.orange
                else -> cc.danger
            }
            CcStatusPill(status, pillColor)
        }
        if (a.initialDiagnosis != null) {
            Text(a.initialDiagnosis!!, style = MaterialTheme.typography.bodySmall, color = cc.text)
        }
        if (a.type == "video" && a.status == "confirmed" && !a.joinUrl.isNullOrBlank()) {
            CcButton(
                "Join video",
                { CustomTabs.open(context, a.joinUrl!!) },
                size = CcButtonSize.SM,
                variant = CcButtonVariant.PRIMARY,
            )
        }
    }
}
```

This mirrors the Doctor portal's teleconsult button (Phase 1) exactly, except the patient side already has `joinUrl` in the payload — no `GET /appointments/:id/teleconsult` call needed, no loading/error state, just open it directly.

- [ ] **Step 3: Compile**

Run: `cd "android/connected-care-native" && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :feature:patient:compileDebugKotlin -q`

Expected: no output (clean build).

- [ ] **Step 4: Commit**

```bash
cd "android/connected-care-native" && git add feature/patient/src/main/java/health/connectedcare/app/feature/patient/PatientScreens.kt
git commit -m "feat(android-native): patient-side teleconsult join + appointment status pill"
```

---

### Task 4: Status pill for medicine taken/pending

**Files:**
- Modify: `android/connected-care-native/feature/patient/src/main/java/health/connectedcare/app/feature/patient/PatientScreens.kt`

- [ ] **Step 1: Replace the plain-text "Taken today" label**

Find, in `MedicineCard`:

```kotlin
        if (m.taken) {
            Text("Taken today", style = MaterialTheme.typography.bodySmall, color = cc.success)
        } else {
            CcButton("Mark taken", onTaken, size = CcButtonSize.SM, variant = CcButtonVariant.SOFT)
        }
```

Replace with:

```kotlin
        if (m.taken) {
            CcStatusPill("Taken today", cc.success)
        } else {
            CcButton("Mark taken", onTaken, size = CcButtonSize.SM, variant = CcButtonVariant.SOFT)
        }
```

(`CcStatusPill` and `CcButton`/`CcButtonSize`/`CcButtonVariant` are already imported from Task 3 — no new imports needed here.)

- [ ] **Step 2: Compile**

Run: `cd "android/connected-care-native" && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :feature:patient:compileDebugKotlin -q`

Expected: no output (clean build).

- [ ] **Step 3: Commit**

```bash
cd "android/connected-care-native" && git add feature/patient/src/main/java/health/connectedcare/app/feature/patient/PatientScreens.kt
git commit -m "feat(android-native): status pill for taken medicines"
```

---

### Task 5: Avatar for the prescribing doctor in medical history

**Files:**
- Modify: `android/connected-care-native/feature/patient/src/main/java/health/connectedcare/app/feature/patient/PatientScreens.kt`

`HistoryEvent` (`core/model/.../Patient.kt`) has a `doctor: String?` field (the doctor's name) already rendered as `Text("Dr. ${e.doctor}", ...)` — add a `CcAvatar` for visual consistency with Doctor/Assistant portal list rows (Phase 1).

- [ ] **Step 1: Add the import**

Add: `import health.connectedcare.app.designsystem.component.CcAvatar`

- [ ] **Step 2: Rewrite HistoryCard**

Find:

```kotlin
@Composable
private fun HistoryCard(e: HistoryEvent) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Text(e.title ?: e.eventType ?: "Event", style = MaterialTheme.typography.titleMedium, color = cc.heading)
        if (e.date != null) Text(e.date!!, style = MaterialTheme.typography.bodySmall, color = cc.muted)
        if (e.description != null) Text(e.description!!, style = MaterialTheme.typography.bodySmall, color = cc.text)
        if (e.doctor != null) Text("Dr. ${e.doctor}", style = MaterialTheme.typography.bodySmall, color = cc.muted)
    }
}
```

Replace with:

```kotlin
@Composable
private fun HistoryCard(e: HistoryEvent) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        if (e.doctor != null) {
            Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.sm), verticalAlignment = Alignment.CenterVertically) {
                CcAvatar(e.doctor!!, size = 28.dp)
                Column {
                    Text(e.title ?: e.eventType ?: "Event", style = MaterialTheme.typography.titleMedium, color = cc.heading)
                    Text("Dr. ${e.doctor}", style = MaterialTheme.typography.bodySmall, color = cc.muted)
                }
            }
        } else {
            Text(e.title ?: e.eventType ?: "Event", style = MaterialTheme.typography.titleMedium, color = cc.heading)
        }
        if (e.date != null) Text(e.date!!, style = MaterialTheme.typography.bodySmall, color = cc.muted)
        if (e.description != null) Text(e.description!!, style = MaterialTheme.typography.bodySmall, color = cc.text)
    }
}
```

- [ ] **Step 3: Add the `Row`/`Alignment`/`dp` imports if not already present**

Check the current import block first — `Row`, `Alignment`, and `androidx.compose.ui.unit.dp` may not all be imported yet in this file. Add whichever of these three are missing:

```kotlin
import androidx.compose.foundation.layout.Row
import androidx.compose.ui.Alignment
import androidx.compose.ui.unit.dp
```

- [ ] **Step 4: Compile**

Run: `cd "android/connected-care-native" && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :feature:patient:compileDebugKotlin -q`

Expected: no output (clean build).

- [ ] **Step 5: Commit**

```bash
cd "android/connected-care-native" && git add feature/patient/src/main/java/health/connectedcare/app/feature/patient/PatientScreens.kt
git commit -m "feat(android-native): doctor avatar in patient medical history"
```

---

### Task 6: Full compile and manual verification

**Files:** none (verification only)

- [ ] **Step 1: Compile every module**

Run: `cd "android/connected-care-native" && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew clean compileDebugKotlin --continue -q`

Expected: no output (clean build across all modules).

- [ ] **Step 2: Run existing unit tests**

Run: `cd "android/connected-care-native" && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew testDebugUnitTest --continue -q`

Expected: no output (all passing).

- [ ] **Step 3: Build a debug APK for manual verification**

Run: `cd "android/connected-care-native" && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :app:assembleDebug -q`

Copy the resulting APK to `releases/Connected-Care-Native-debug.apk`, matching Phase 1's convention.

- [ ] **Step 4: Manual verification checklist** (for whoever installs the APK — no emulator available in this environment)

Using the demo patient account (`01710000005` / `demo1234`):
1. Walk every tab (Home, Visits, Meds, History, Profile, Help) — back button/gesture returns to the correct previous screen from every one.
2. Confirm the bottom nav's active tab is correctly highlighted after navigating, not stuck on Home.
3. Confirm appointment cards show a colored status pill.
4. If any appointment has `type: video` and `status: confirmed` with a `joinUrl`, confirm "Join video" opens it in a Custom Tab.
5. Confirm taken medicines show a green "Taken today" pill instead of plain text.
6. Confirm history events with a doctor name show a small avatar circle.

- [ ] **Step 5: Push**

Follow the same worktree-merge-to-main flow as Phase 1 (Foundation): full-implementation code review, then `superpowers:finishing-a-development-branch`.
