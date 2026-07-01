# Native Android P0 — Emulator + Scaffold Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up a working Android emulator on this machine, then scaffold a brand-new native Compose project (`android/connected-care/`) with a light-brand theme, a hamburger-drawer `RootNavHost`, and one placeholder screen — proven booting, navigating, and back-handling correctly via real emulator screenshots, not just a clean compile.

**Architecture:** Fresh multi-module Gradle project: `:app` (application module), `:core:designsystem` (theme + `CcAvatar`/`CcStatusPill`/`CcStatTile`/`CcCard` tokens+components), `:core:navigation` (`RootNavHost` with `ModalNavigationDrawer`, `PortalDrawer`, `PortalTopBar`, `Routes`). No networking/auth/data modules yet — those arrive in Phase 1 when they have real content (YAGNI: an empty module is not a deliverable).

**Tech Stack:** Kotlin 2.2.21, AGP 8.7.3, Gradle 8.14.4 (the exact AGP/Gradle pairing already proven working on this machine by `mobile/connected-care-android`), Jetpack Compose (BOM `2026.06.01`), Navigation Compose `2.9.8`, Material3 (via BOM), Material Icons Extended `1.7.8`.

---

## Context for the implementer

- The previous native Android project (`android/connected-care-native`) was **deleted**. This is a from-scratch project at a new path: **`android/connected-care/`**. Do not look for old code to reuse — there is none.
- This machine has **no Android emulator set up**: no AVDs, no system images, no `cmdline-tools`/`sdkmanager`. Only the raw `emulator` binary and `adb` exist. Tasks 1–3 build that from scratch. **If Task 2 or 3 fails to produce a bootable emulator, stop and report back — do not fall back to "compile only" verification.** That silent fallback is exactly what caused the last three native-app attempts to ship broken.
- No standalone JDK 21 exists on this machine — only JDK 25 (breaks the Kotlin compiler) and Android Studio's bundled JBR 21 at `/Applications/Android Studio.app/Contents/jbr/Contents/Home`. Every `./gradlew` invocation in this plan must export `JAVA_HOME` to that path.
- `ANDROID_HOME` is `$HOME/Library/Android/sdk`. `platforms/android-35` and `build-tools/35.0.0` already exist there (confirmed). `platform-tools/adb` already exists.
- Design tokens (colors) come from `docs/superpowers/specs/2026-07-01-android-native-fullrebuild-design.md`: `primary #252B60`, `mint #A6CCC1`, `blue #8CB9F3`, `pink #E6C3CC`. This plan adds `orange #F3B78C` and `yellow #F3E38C` to complete the 5-color avatar palette referenced by that spec.
- Package base / applicationId: **`health.connectedcare.nativeapp`** — deliberately distinct from the webshell's `health.connectedcare` and the patient PWA's `health.connectedcare.patient`, so all three can be installed side-by-side on the same phone for comparison.

---

### Task 1: Verify emulator toolchain prerequisites

**Files:** none (verification only)

- [ ] **Step 1: Confirm JBR, SDK platform, and network are all present**

Run:
```bash
ls -d "/Applications/Android Studio.app/Contents/jbr/Contents/Home" && \
ls "$HOME/Library/Android/sdk/platforms/android-35" && \
ls "$HOME/Library/Android/sdk/platform-tools/adb" && \
curl -sI --max-time 5 https://dl.google.com/android/repository/commandlinetools-mac-11076708_latest.zip | head -1
```
Expected: all four lines succeed, last line reads `HTTP/2 200`.

If any of these fail (JBR missing, no network), **stop and report** — do not proceed to Task 2 with a workaround.

- [ ] **Step 2: Confirm no stale AVD/system-image state to avoid conflicts**

Run: `"$HOME/Library/Android/sdk/emulator/emulator" -list-avds`
Expected: empty output (no existing AVDs). If an AVD already exists from a prior attempt, note its name and skip the `avdmanager create avd` step in Task 3 (reuse it) instead of creating a duplicate.

---

### Task 2: Install Android cmdline-tools + accept licenses

**Files:**
- Create (untracked, machine-local, never committed): `$HOME/Library/Android/sdk/cmdline-tools/latest/`

- [ ] **Step 1: Download and install cmdline-tools**

```bash
cd /tmp
curl -sL -o cmdline-tools.zip "https://dl.google.com/android/repository/commandlinetools-mac-11076708_latest.zip"
mkdir -p "$HOME/Library/Android/sdk/cmdline-tools"
unzip -q cmdline-tools.zip -d "$HOME/Library/Android/sdk/cmdline-tools"
mv "$HOME/Library/Android/sdk/cmdline-tools/cmdline-tools" "$HOME/Library/Android/sdk/cmdline-tools/latest"
"$HOME/Library/Android/sdk/cmdline-tools/latest/bin/sdkmanager" --version
```
Expected: a version number is printed (e.g. `21.0`), no error.

- [ ] **Step 2: Accept all SDK licenses**

```bash
yes | "$HOME/Library/Android/sdk/cmdline-tools/latest/bin/sdkmanager" --licenses --sdk_root="$HOME/Library/Android/sdk" > /tmp/license-accept.log 2>&1
tail -5 /tmp/license-accept.log
```
Expected: output ends with `All SDK package licenses accepted.`

- [ ] **Step 3: Install platform-tools, platform, build-tools (idempotent if already present)**

```bash
"$HOME/Library/Android/sdk/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$HOME/Library/Android/sdk" \
  "platform-tools" "platforms;android-35" "build-tools;35.0.0"
```
Expected: exits 0. `platforms;android-35` and `build-tools;35.0.0` already existed before this plan, so this step should report them already installed or reinstall cleanly — either is fine.

---

### Task 3: Create and boot an AVD, prove screenshot capture works

**Files:** none (emulator state only, machine-local)

- [ ] **Step 1: Find the arm64 system image package id for API 35 and install it**

```bash
"$HOME/Library/Android/sdk/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$HOME/Library/Android/sdk" --list 2>/dev/null | grep "system-images;android-35;google_apis;arm64-v8a"
```
Expected: one line showing that exact package id available. **If this line is not present, search the `--list` output for any `system-images;android-35;*;arm64-v8a` or `system-images;android-34;*;arm64-v8a` entry and use that instead — do not guess a package id that wasn't confirmed in the listing.**

Then install it (substitute the confirmed package id if it differs from the one below):
```bash
"$HOME/Library/Android/sdk/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$HOME/Library/Android/sdk" \
  "system-images;android-35;google_apis;arm64-v8a"
```
Expected: exits 0, `~1.2GB` downloaded.

- [ ] **Step 2: Find an available Pixel device profile**

```bash
"$HOME/Library/Android/sdk/cmdline-tools/latest/bin/avdmanager" list device | grep -i "id: " | grep -i pixel | tail -5
```
Expected: several `id: N or "pixel_N"` lines. Pick the **highest-numbered available Pixel phone profile** (not "Pixel Tablet", not "Pixel C") — call this `<device_id>` for the next step.

- [ ] **Step 3: Create the AVD**

```bash
echo "no" | "$HOME/Library/Android/sdk/cmdline-tools/latest/bin/avdmanager" create avd \
  --name "cc_p0" \
  --package "system-images;android-35;google_apis;arm64-v8a" \
  --device "<device_id>" \
  --sdcard 512M
```
(Replace `<device_id>` with the value found in Step 2. `echo "no"` declines the "create custom hardware profile" prompt.)
Expected: `Created AVD 'cc_p0' ...`

- [ ] **Step 4: Boot the AVD headless**

```bash
"$HOME/Library/Android/sdk/emulator/emulator" -avd cc_p0 -no-window -no-audio -no-boot-anim -gpu swiftshader_indirect > /tmp/emulator.log 2>&1 &
"$HOME/Library/Android/sdk/platform-tools/adb" wait-for-device
"$HOME/Library/Android/sdk/platform-tools/adb" shell 'while [[ -z $(getprop sys.boot_completed) ]]; do sleep 1; done'
"$HOME/Library/Android/sdk/platform-tools/adb" devices
```
Expected: `adb devices` lists one device with state `device` (not `offline`). This may take 1–3 minutes on first boot.

- [ ] **Step 5: Prove screenshot capture works end-to-end**

```bash
"$HOME/Library/Android/sdk/platform-tools/adb" exec-out screencap -p > /tmp/p0-boot-proof.png
file /tmp/p0-boot-proof.png
```
Expected: `/tmp/p0-boot-proof.png: PNG image data, ...` with non-zero dimensions. Read the file with the Read tool to visually confirm it shows the emulator's home screen.

**If Step 4 or Step 5 fails (emulator won't boot, or boots but screenshot is blank/errors), stop here and report the exact failure to the user before continuing to Task 4.** This is the gate the whole rebuild strategy depends on.

---

### Task 4: Scaffold the Gradle root project

**Files:**
- Create: `android/connected-care/settings.gradle.kts`
- Create: `android/connected-care/build.gradle.kts`
- Create: `android/connected-care/gradle/libs.versions.toml`
- Create: `android/connected-care/gradle.properties`
- Create: `android/connected-care/.gitignore`
- Create: `android/connected-care/gradle/wrapper/gradle-wrapper.properties` (copied)
- Create: `android/connected-care/gradle/wrapper/gradle-wrapper.jar` (copied)
- Create: `android/connected-care/gradlew`, `android/connected-care/gradlew.bat` (copied)

- [ ] **Step 1: Create directory and copy the proven Gradle wrapper**

There is no system `gradle` binary on this machine, so copy the already-working wrapper (Gradle 8.14.4) from the existing webshell project rather than trying to generate one:

```bash
mkdir -p "android/connected-care/gradle/wrapper"
cp "mobile/connected-care-android/android/gradle/wrapper/gradle-wrapper.jar" "android/connected-care/gradle/wrapper/gradle-wrapper.jar"
cp "mobile/connected-care-android/android/gradle/wrapper/gradle-wrapper.properties" "android/connected-care/gradle/wrapper/gradle-wrapper.properties"
cp "mobile/connected-care-android/android/gradlew" "android/connected-care/gradlew"
cp "mobile/connected-care-android/android/gradlew.bat" "android/connected-care/gradlew.bat"
chmod +x "android/connected-care/gradlew"
cat "android/connected-care/gradle/wrapper/gradle-wrapper.properties"
```
Expected: prints a properties file whose `distributionUrl` contains `gradle-8.14.4-all.zip`.

- [ ] **Step 2: Write `settings.gradle.kts`**

```kotlin
pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "ConnectedCare"
include(":app", ":core:designsystem", ":core:navigation")
```

- [ ] **Step 3: Write the version catalog `gradle/libs.versions.toml`**

```toml
[versions]
agp = "8.7.3"
kotlin = "2.2.21"
composeBom = "2026.06.01"
activityCompose = "1.13.0"
navigationCompose = "2.9.8"
materialIconsExtended = "1.7.8"
coreKtx = "1.19.0"
lifecycle = "2.11.0"

[libraries]
androidx-core-ktx = { group = "androidx.core", name = "core-ktx", version.ref = "coreKtx" }
androidx-activity-compose = { group = "androidx.activity", name = "activity-compose", version.ref = "activityCompose" }
androidx-lifecycle-runtime-ktx = { group = "androidx.lifecycle", name = "lifecycle-runtime-ktx", version.ref = "lifecycle" }
androidx-lifecycle-viewmodel-compose = { group = "androidx.lifecycle", name = "lifecycle-viewmodel-compose", version.ref = "lifecycle" }
androidx-navigation-compose = { group = "androidx.navigation", name = "navigation-compose", version.ref = "navigationCompose" }
compose-bom = { group = "androidx.compose", name = "compose-bom", version.ref = "composeBom" }
compose-material-icons-extended = { group = "androidx.compose.material", name = "material-icons-extended", version.ref = "materialIconsExtended" }

[plugins]
android-application = { id = "com.android.application", version.ref = "agp" }
android-library = { id = "com.android.library", version.ref = "agp" }
kotlin-android = { id = "org.jetbrains.kotlin.android", version.ref = "kotlin" }
kotlin-compose = { id = "org.jetbrains.kotlin.plugin.compose", version.ref = "kotlin" }
```

- [ ] **Step 4: Write root `build.gradle.kts`**

```kotlin
plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.android.library) apply false
    alias(libs.plugins.kotlin.android) apply false
    alias(libs.plugins.kotlin.compose) apply false
}
```

- [ ] **Step 5: Write `gradle.properties`**

```properties
org.gradle.jvmargs=-Xmx4096m -Dfile.encoding=UTF-8
android.useAndroidX=true
android.nonTransitiveRClass=true
kotlin.code.style=official
```

- [ ] **Step 6: Write `.gitignore`**

```
*.iml
.gradle/
/local.properties
.idea/
.DS_Store
**/build/
/captures
.cxx/
```

- [ ] **Step 7: Write machine-local `local.properties` (gitignored, not committed)**

```bash
echo "sdk.dir=$HOME/Library/Android/sdk" > "android/connected-care/local.properties"
```

- [ ] **Step 8: Commit the scaffold so far**

```bash
git add android/connected-care/settings.gradle.kts android/connected-care/build.gradle.kts \
  android/connected-care/gradle.properties android/connected-care/.gitignore \
  android/connected-care/gradle/wrapper android/connected-care/gradlew android/connected-care/gradlew.bat
git commit -m "feat(android): fresh Gradle root scaffold for native rebuild (P0)"
```

---

### Task 5: `core:designsystem` module — theme, tokens, shared components

**Files:**
- Create: `android/connected-care/core/designsystem/build.gradle.kts`
- Create: `android/connected-care/core/designsystem/src/main/AndroidManifest.xml`
- Create: `android/connected-care/core/designsystem/src/main/java/health/connectedcare/native/designsystem/CcColor.kt`
- Create: `android/connected-care/core/designsystem/src/main/java/health/connectedcare/native/designsystem/CcTheme.kt`
- Create: `android/connected-care/core/designsystem/src/main/java/health/connectedcare/native/designsystem/CcAvatar.kt`
- Create: `android/connected-care/core/designsystem/src/main/java/health/connectedcare/native/designsystem/CcStatusPill.kt`
- Create: `android/connected-care/core/designsystem/src/main/java/health/connectedcare/native/designsystem/CcStatTile.kt`
- Create: `android/connected-care/core/designsystem/src/main/java/health/connectedcare/native/designsystem/CcCard.kt`

- [ ] **Step 1: Module build file**

`android/connected-care/core/designsystem/build.gradle.kts`:
```kotlin
plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
}

android {
    namespace = "health.connectedcare.nativeapp.designsystem"
    compileSdk = 35

    defaultConfig {
        minSdk = 26
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    buildFeatures {
        compose = true
    }
}

dependencies {
    implementation(platform(libs.compose.bom))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.foundation:foundation")
}
```

- [ ] **Step 2: Manifest**

`android/connected-care/core/designsystem/src/main/AndroidManifest.xml`:
```xml
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android" />
```

- [ ] **Step 3: Color tokens**

`CcColor.kt`:
```kotlin
package health.connectedcare.nativeapp.designsystem

import androidx.compose.ui.graphics.Color

object CcColor {
    val Primary = Color(0xFF252B60)
    val Mint = Color(0xFFA6CCC1)
    val Blue = Color(0xFF8CB9F3)
    val Pink = Color(0xFFE6C3CC)
    val Orange = Color(0xFFF3B78C)
    val Yellow = Color(0xFFF3E38C)

    val Background = Color(0xFFFAFAFC)
    val Surface = Color(0xFFFFFFFF)
    val TextPrimary = Color(0xFF1A1A2E)
    val TextSecondary = Color(0xFF6B6B80)
    val ErrorRed = Color(0xFFD64545)

    val AvatarPalette = listOf(Mint, Blue, Pink, Orange, Yellow)
}
```

- [ ] **Step 4: Theme (light only, no dark mode)**

`CcTheme.kt`:
```kotlin
package health.connectedcare.nativeapp.designsystem

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val CcLightColorScheme = lightColorScheme(
    primary = CcColor.Primary,
    onPrimary = Color.White,
    secondary = CcColor.Blue,
    background = CcColor.Background,
    surface = CcColor.Surface,
    onBackground = CcColor.TextPrimary,
    onSurface = CcColor.TextPrimary,
    error = CcColor.ErrorRed,
)

@Composable
fun CcTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = CcLightColorScheme,
        typography = Typography(),
        content = content,
    )
}
```

- [ ] **Step 5: `CcAvatar`**

```kotlin
package health.connectedcare.nativeapp.designsystem

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

@Composable
fun CcAvatar(
    name: String,
    modifier: Modifier = Modifier,
    size: Dp = 40.dp,
) {
    val initials = name.trim().split(" ")
        .filter { it.isNotBlank() }
        .take(2)
        .joinToString("") { it.first().uppercase() }
        .ifBlank { "?" }
    val color = CcColor.AvatarPalette[(name.hashCode() and Int.MAX_VALUE) % CcColor.AvatarPalette.size]

    Box(
        modifier = modifier
            .size(size)
            .clip(CircleShape)
            .background(color),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = initials,
            color = CcColor.TextPrimary,
            fontWeight = FontWeight.SemiBold,
            fontSize = (size.value / 2.4).sp,
        )
    }
}
```

- [ ] **Step 6: `CcStatusPill`**

```kotlin
package health.connectedcare.nativeapp.designsystem

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

@Composable
fun CcStatusPill(
    text: String,
    color: Color,
    modifier: Modifier = Modifier,
) {
    Text(
        text = text,
        color = color,
        fontSize = 12.sp,
        fontWeight = FontWeight.Medium,
        modifier = modifier
            .clip(RoundedCornerShape(50))
            .background(color.copy(alpha = 0.15f))
            .padding(horizontal = 10.dp, vertical = 4.dp),
    )
}
```

- [ ] **Step 7: `CcStatTile`**

```kotlin
package health.connectedcare.nativeapp.designsystem

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

@Composable
fun CcStatTile(
    label: String,
    value: String,
    tint: Color,
    modifier: Modifier = Modifier,
) {
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(16.dp))
            .background(tint.copy(alpha = 0.18f))
            .padding(16.dp),
    ) {
        Text(text = value, fontSize = 22.sp, fontWeight = FontWeight.Bold, color = CcColor.TextPrimary)
        Text(text = label, fontSize = 13.sp, color = CcColor.TextSecondary)
    }
}
```

- [ ] **Step 8: `CcCard`**

```kotlin
package health.connectedcare.nativeapp.designsystem

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

@Composable
fun CcCard(
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit,
) {
    Card(
        modifier = modifier,
        colors = CardDefaults.cardColors(containerColor = CcColor.Surface),
        border = BorderStroke(1.dp, CcColor.TextSecondary.copy(alpha = 0.15f)),
    ) {
        Box(Modifier.padding(16.dp)) { content() }
    }
}
```

- [ ] **Step 9: Commit**

```bash
git add android/connected-care/core/designsystem
git commit -m "feat(android): core:designsystem module — theme, tokens, shared components (P0)"
```

---

### Task 6: `core:navigation` module — hamburger drawer + `RootNavHost`

**Files:**
- Create: `android/connected-care/core/navigation/build.gradle.kts`
- Create: `android/connected-care/core/navigation/src/main/AndroidManifest.xml`
- Create: `android/connected-care/core/navigation/src/main/java/health/connectedcare/native/navigation/Routes.kt`
- Create: `android/connected-care/core/navigation/src/main/java/health/connectedcare/native/navigation/DrawerItem.kt`
- Create: `android/connected-care/core/navigation/src/main/java/health/connectedcare/native/navigation/PortalTopBar.kt`
- Create: `android/connected-care/core/navigation/src/main/java/health/connectedcare/native/navigation/PortalDrawer.kt`
- Create: `android/connected-care/core/navigation/src/main/java/health/connectedcare/native/navigation/RootNavHost.kt`

- [ ] **Step 1: Module build file**

```kotlin
plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
}

android {
    namespace = "health.connectedcare.nativeapp.navigation"
    compileSdk = 35

    defaultConfig {
        minSdk = 26
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    buildFeatures {
        compose = true
    }
}

dependencies {
    implementation(project(":core:designsystem"))
    implementation(platform(libs.compose.bom))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material3:material3")
    implementation(libs.androidx.navigation.compose)
    implementation(libs.compose.material.icons.extended)
    implementation(libs.androidx.activity.compose)
}
```

- [ ] **Step 2: Manifest**

```xml
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android" />
```

- [ ] **Step 3: `Routes`**

```kotlin
package health.connectedcare.nativeapp.navigation

object Routes {
    const val HOME = "home"
    const val PROFILE = "profile"
    const val SETTINGS = "settings"
}
```

- [ ] **Step 4: `DrawerItem`**

```kotlin
package health.connectedcare.nativeapp.navigation

import androidx.compose.ui.graphics.vector.ImageVector

data class DrawerItem(
    val route: String,
    val label: String,
    val icon: ImageVector,
)
```

- [ ] **Step 5: `PortalTopBar`**

```kotlin
package health.connectedcare.nativeapp.navigation

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material3.CenterAlignedTopAppBar
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import health.connectedcare.nativeapp.designsystem.CcColor

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PortalTopBar(
    title: String,
    onMenuClick: () -> Unit,
) {
    CenterAlignedTopAppBar(
        title = { Text(title) },
        navigationIcon = {
            IconButton(onClick = onMenuClick) {
                Icon(Icons.Filled.Menu, contentDescription = "Open menu")
            }
        },
        colors = TopAppBarDefaults.centerAlignedTopAppBarColors(
            containerColor = CcColor.Surface,
            titleContentColor = CcColor.TextPrimary,
        ),
    )
}
```

- [ ] **Step 6: `PortalDrawer`**

```kotlin
package health.connectedcare.nativeapp.navigation

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalDrawerSheet
import androidx.compose.material3.NavigationDrawerItem
import androidx.compose.material3.NavigationDrawerItemDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import health.connectedcare.nativeapp.designsystem.CcColor

@Composable
fun PortalDrawer(
    items: List<DrawerItem>,
    currentRoute: String?,
    onItemClick: (DrawerItem) -> Unit,
) {
    ModalDrawerSheet {
        Text(
            text = "Connected Care",
            modifier = Modifier
                .fillMaxWidth()
                .padding(24.dp),
        )
        Column {
            items.forEach { item ->
                NavigationDrawerItem(
                    label = { Text(item.label) },
                    icon = { Icon(item.icon, contentDescription = null) },
                    selected = item.route == currentRoute,
                    onClick = { onItemClick(item) },
                    colors = NavigationDrawerItemDefaults.colors(
                        selectedContainerColor = CcColor.Primary.copy(alpha = 0.12f),
                        selectedTextColor = CcColor.Primary,
                        selectedIconColor = CcColor.Primary,
                    ),
                    modifier = Modifier.padding(horizontal = 12.dp),
                )
            }
        }
    }
}
```

- [ ] **Step 7: `RootNavHost`**

```kotlin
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
```

- [ ] **Step 8: Commit**

```bash
git add android/connected-care/core/navigation
git commit -m "feat(android): core:navigation module — hamburger drawer RootNavHost (P0)"
```

---

### Task 7: `app` module — wire it together

**Files:**
- Create: `android/connected-care/app/build.gradle.kts`
- Create: `android/connected-care/app/src/main/AndroidManifest.xml`
- Create: `android/connected-care/app/src/main/java/health/connectedcare/native/ConnectedCareApp.kt`
- Create: `android/connected-care/app/src/main/java/health/connectedcare/native/MainActivity.kt`
- Create: `android/connected-care/app/src/main/java/health/connectedcare/native/ui/PlaceholderScreen.kt`
- Create: `android/connected-care/app/src/main/res/values/strings.xml`
- Create: `android/connected-care/app/src/main/res/values/themes.xml`
- Create: `android/connected-care/app/src/main/res/values/colors.xml`
- Create: `android/connected-care/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml`
- Create: `android/connected-care/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml`
- Create: `android/connected-care/app/src/main/res/drawable/ic_launcher_foreground.xml`

- [ ] **Step 1: Module build file**

```kotlin
plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
}

android {
    namespace = "health.connectedcare.nativeapp"
    compileSdk = 35

    defaultConfig {
        applicationId = "health.connectedcare.nativeapp"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "0.1.0-p0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    buildFeatures {
        compose = true
    }
}

dependencies {
    implementation(project(":core:designsystem"))
    implementation(project(":core:navigation"))

    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.lifecycle.viewmodel.compose)

    implementation(platform(libs.compose.bom))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    debugImplementation("androidx.compose.ui:ui-tooling")
}
```

- [ ] **Step 2: Manifest**

```xml
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <application
        android:name=".ConnectedCareApp"
        android:allowBackup="false"
        android:icon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:theme="@style/Theme.ConnectedCare"
        android:supportsRtl="true">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:theme="@style/Theme.ConnectedCare">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>

</manifest>
```

- [ ] **Step 3: Application class**

```kotlin
package health.connectedcare.nativeapp

import android.app.Application

class ConnectedCareApp : Application()
```

- [ ] **Step 4: `MainActivity`**

```kotlin
package health.connectedcare.nativeapp

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import health.connectedcare.nativeapp.designsystem.CcTheme
import health.connectedcare.nativeapp.navigation.RootNavHost
import health.connectedcare.nativeapp.ui.PlaceholderScreen

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            CcTheme {
                RootNavHost { route -> PlaceholderScreen(route = route) }
            }
        }
    }
}
```

- [ ] **Step 5: `PlaceholderScreen`**

```kotlin
package health.connectedcare.nativeapp.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import health.connectedcare.nativeapp.designsystem.CcColor
import health.connectedcare.nativeapp.designsystem.CcStatTile

@Composable
fun PlaceholderScreen(route: String) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Text(text = "P0 scaffold — $route section")
        CcStatTile(
            label = "Phase",
            value = "P0",
            tint = CcColor.Blue,
            modifier = Modifier.padding(top = 16.dp),
        )
    }
}
```

- [ ] **Step 6: Resources**

`res/values/strings.xml`:
```xml
<resources>
    <string name="app_name">Connected Care</string>
</resources>
```

`res/values/themes.xml`:
```xml
<resources>
    <style name="Theme.ConnectedCare" parent="android:Theme.Material.Light.NoActionBar" />
</resources>
```

`res/values/colors.xml`:
```xml
<resources>
    <color name="ic_launcher_background">#252B60</color>
</resources>
```

`res/mipmap-anydpi-v26/ic_launcher.xml` and `res/mipmap-anydpi-v26/ic_launcher_round.xml` (identical content, two files):
```xml
<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
</adaptive-icon>
```

`res/drawable/ic_launcher_foreground.xml`:
```xml
<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M34,34 L74,34 L74,74 L34,74 Z" />
</vector>
```

- [ ] **Step 7: Commit**

```bash
git add android/connected-care/app
git commit -m "feat(android): app module wired to RootNavHost + placeholder screen (P0)"
```

---

### Task 8: Build, install on emulator, verify boot + drawer + back — the gate

**Files:** none (verification only, produces screenshot artifacts)

- [ ] **Step 1: Compile**

```bash
cd "android/connected-care"
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :app:compileDebugKotlin --continue
```
Expected: `BUILD SUCCESSFUL`.

- [ ] **Step 2: Assemble the debug APK**

```bash
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :app:assembleDebug
```
Expected: `BUILD SUCCESSFUL`, produces `app/build/outputs/apk/debug/app-debug.apk`.

- [ ] **Step 3: Confirm the emulator from Task 3 is still running; if not, reboot it**

```bash
"$HOME/Library/Android/sdk/platform-tools/adb" devices
```
Expected: one `device` entry. If empty, repeat Task 3 Step 4 (boot) before continuing.

- [ ] **Step 4: Install and launch**

```bash
"$HOME/Library/Android/sdk/platform-tools/adb" install -r "app/build/outputs/apk/debug/app-debug.apk"
"$HOME/Library/Android/sdk/platform-tools/adb" shell am start -n health.connectedcare.nativeapp/.MainActivity
sleep 3
"$HOME/Library/Android/sdk/platform-tools/adb" exec-out screencap -p > /tmp/p0-01-home.png
```
Expected: `Success` from install, activity starts with no crash. Read `/tmp/p0-01-home.png` with the Read tool: confirm it shows the "Connected Care" top bar with a hamburger icon, and "P0 scaffold — home section" text with a "P0" stat tile.

- [ ] **Step 5: Open the drawer and confirm it renders**

Look at the screenshot from Step 4 to find the hamburger icon's approximate pixel position (top-left of the app bar), then tap it:
```bash
"$HOME/Library/Android/sdk/platform-tools/adb" shell input tap <x> <y>
sleep 1
"$HOME/Library/Android/sdk/platform-tools/adb" exec-out screencap -p > /tmp/p0-02-drawer-open.png
```
Read `/tmp/p0-02-drawer-open.png`: confirm the drawer sheet is now visible showing "Connected Care" header and three items — Home, Profile, Settings.

- [ ] **Step 6: Navigate to a drawer item**

Locate the "Profile" item in the screenshot, tap it:
```bash
"$HOME/Library/Android/sdk/platform-tools/adb" shell input tap <x> <y>
sleep 1
"$HOME/Library/Android/sdk/platform-tools/adb" exec-out screencap -p > /tmp/p0-03-profile.png
```
Read `/tmp/p0-03-profile.png`: confirm the top bar title now reads "Profile" and body text reads "P0 scaffold — profile section". This proves `NavHost` navigation (not a fake `when(route)` router) is actually driving the UI.

- [ ] **Step 7: Prove the system back button pops the stack correctly (the exact thing that was broken before)**

```bash
"$HOME/Library/Android/sdk/platform-tools/adb" shell input keyevent 4
sleep 1
"$HOME/Library/Android/sdk/platform-tools/adb" exec-out screencap -p > /tmp/p0-04-after-back.png
```
Read `/tmp/p0-04-after-back.png`: confirm the app is **still open** (not kicked to the phone home screen — this was the exact bug reported before) and the top bar reads "Home" (Navigation Compose's default back behavior pops to the previous back-stack entry). Then press back again:
```bash
"$HOME/Library/Android/sdk/platform-tools/adb" shell input keyevent 4
sleep 1
"$HOME/Library/Android/sdk/platform-tools/adb" shell dumpsys window | grep -i "mCurrentFocus"
```
Expected: focus has moved away from `health.connectedcare.nativeapp` (app exits on second back from the true start destination — correct, expected Android behavior, not a bug).

- [ ] **Step 8: If any of Steps 4–7 shows wrong behavior (blank screen, crash, drawer doesn't open, back exits to phone home on the FIRST press from a non-start screen), stop and fix the root cause before marking this task done.** Do not report P0 as complete on a clean compile alone — that is the exact failure mode this whole plan exists to prevent.

- [ ] **Step 9: Commit the verification artifacts note and mark P0 done**

```bash
mkdir -p "android/connected-care/docs/verification"
cp /tmp/p0-0*.png "android/connected-care/docs/verification/"
git add "android/connected-care/docs/verification"
git commit -m "test(android): P0 emulator verification screenshots — boot, drawer, nav, back all confirmed working"
```

---

## Self-review notes (completed during plan writing)

- **Spec coverage:** P0 section of `docs/superpowers/specs/2026-07-01-android-native-fullrebuild-design.md` requirements — emulator standup ✅ (Tasks 1–3), fresh Gradle scaffold ✅ (Task 4), design-system components ✅ (Task 5), light-only theme ✅ (Task 5 Step 4), hamburger drawer navigation ✅ (Task 6–7), "app boots, drawer opens, back works — screenshotted" gate ✅ (Task 8). Auth/security-fix/portal features are explicitly out of scope for P0 per the spec's phasing — they are Phase 1+.
- **No placeholders:** every file has complete code, every command has an expected output.
- **Type consistency:** `RootNavHost(screenContent: @Composable (route: String) -> Unit)` in Task 6 Step 7 matches the call site `RootNavHost { route -> PlaceholderScreen(route = route) }` in Task 7 Step 4. `DrawerItem(route, label, icon)` fields match usage in `PortalDrawer` and `RootNavHost`. `CcStatTile(label, value, tint, modifier)` signature in Task 5 Step 7 matches the call in Task 7 Step 5.
