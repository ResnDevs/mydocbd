# Android Native P0 — Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up the multi-module Gradle project `android/connected-care-native/` with design system, networking, auth/session, models, and release wiring — compiling to a signed-capable debug **APK** and release **AAB**.

**Architecture:** Multi-module (`:app` + `:core:*`), Jetpack Compose + Material 3, Hilt DI, Retrofit + kotlinx.serialization, MVVM. Online-first. This phase builds the shared foundation every portal (P1–P8) depends on. No portal screens yet — a smoke screen proves the theme + DI + network wiring boot.

**Tech Stack:** Kotlin 2.0.21 · AGP 8.7.3 · Gradle 8.14.4 · Compose BOM 2024.12.01 · Material3 + material3-adaptive · Hilt 2.52 · Retrofit 2.11 + OkHttp 4.12 + kotlinx.serialization 1.7.3 · security-crypto 1.1.0-alpha06 · DataStore 1.1.1 · Coil 2.7 · Firebase BoM 33.7.0.

**Spec:** `docs/superpowers/specs/2026-06-30-android-native-compose-design.md`

**Build environment (this machine):**
- `JAVA_HOME=/Applications/Android Studio.app/Contents/jbr/Contents/Home` (JDK 21 — do NOT use system JDK 25)
- Android SDK: `/Users/m3air/Library/Android/sdk` (platforms 34/35/36 installed)
- All `./gradlew` commands run from `android/connected-care-native/` with that `JAVA_HOME`.

---

## File structure (created in this phase)

```
android/connected-care-native/
  settings.gradle.kts                 # module includes + repos
  build.gradle.kts                    # root, plugins apply false
  gradle.properties                   # jvm args, AndroidX, Compose flags
  local.properties                    # sdk.dir (git-ignored)
  .gitignore
  gradle/libs.versions.toml           # version catalog (single source of versions)
  gradle/wrapper/gradle-wrapper.properties  # Gradle 8.14.4
  gradlew, gradlew.bat, gradle-wrapper.jar  # copied from existing shell
  keystore.properties.example         # signing template (committed)
  app/
    build.gradle.kts
    proguard-rules.pro
    src/main/AndroidManifest.xml
    src/main/java/health/connectedcare/native/ConnectedCareApplication.kt
    src/main/java/health/connectedcare/native/MainActivity.kt
    src/main/java/health/connectedcare/native/RootNavHost.kt
    src/main/java/health/connectedcare/native/SmokeScreen.kt
    src/main/res/values/strings.xml
    src/main/res/values-bn/strings.xml
    src/test/java/health/connectedcare/native/SmokeTest.kt
  core/designsystem/  (theme + components + tests)
  core/model/         (Session, User DTOs + tests)
  core/network/       (ApiClient, AuthInterceptor, ApiResult, error adapter + tests)
  core/auth/          (SessionStore, AuthState + tests)
  core/common/        (LanguageManager, PhoneFormatter, DateFormatter + tests)
  core/ui/            (PortalScaffold adaptive skeleton)
  core/data/          (base repository scaffolding)
play/                 (Play Store metadata templates — created in P8, stubbed here)
scripts/native-copy-artifact.mjs      (repo scripts/ — copies APK/AAB to releases/)
```

Root `package.json` gains `native:android:*` scripts. `releases/.gitignore` already ignores binaries.

---

## Task 1: Gradle skeleton + version catalog

**Files:**
- Create: `android/connected-care-native/settings.gradle.kts`
- Create: `android/connected-care-native/build.gradle.kts`
- Create: `android/connected-care-native/gradle.properties`
- Create: `android/connected-care-native/gradle/libs.versions.toml`
- Create: `android/connected-care-native/.gitignore`
- Copy: gradle wrapper (`gradlew`, `gradlew.bat`, `gradle/wrapper/*`) from `mobile/connected-care-android/android/`

- [ ] **Step 1: Copy the proven Gradle wrapper**

```bash
SRC="mobile/connected-care-android/android"
DST="android/connected-care-native"
mkdir -p "$DST/gradle/wrapper"
cp "$SRC/gradlew" "$SRC/gradlew.bat" "$DST/"
cp "$SRC/gradle/wrapper/gradle-wrapper.jar" "$SRC/gradle/wrapper/gradle-wrapper.properties" "$DST/gradle/wrapper/"
chmod +x "$DST/gradlew"
```
Confirm `gradle-wrapper.properties` shows `gradle-8.14.4-all.zip`.

- [ ] **Step 2: Write `settings.gradle.kts`**

```kotlin
pluginManagement {
    repositories { google(); mavenCentral(); gradlePluginPortal() }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories { google(); mavenCentral() }
}
rootProject.name = "connected-care-native"
include(":app")
include(":core:designsystem", ":core:model", ":core:network", ":core:auth", ":core:common", ":core:ui", ":core:data")
```

- [ ] **Step 3: Write `gradle/libs.versions.toml`**

```toml
[versions]
agp = "8.7.3"
kotlin = "2.0.21"
ksp = "2.0.21-1.0.28"
hilt = "2.52"
coreKtx = "1.13.1"
lifecycle = "2.8.7"
activityCompose = "1.9.3"
composeBom = "2024.12.01"
adaptive = "1.0.0"
navigation = "2.8.5"
retrofit = "2.11.0"
okhttp = "4.12.0"
serialization = "1.7.3"
retrofitSerialization = "1.0.0"
securityCrypto = "1.1.0-alpha06"
datastore = "1.1.1"
coil = "2.7.0"
firebaseBom = "33.7.0"
appcompat = "1.7.0"
junit = "4.13.2"
robolectric = "4.14.1"
coroutinesTest = "1.9.0"
androidxTestExt = "1.2.1"
espresso = "3.6.1"

[libraries]
androidx-core-ktx = { module = "androidx.core:core-ktx", version.ref = "coreKtx" }
androidx-appcompat = { module = "androidx.appcompat:appcompat", version.ref = "appcompat" }
androidx-lifecycle-runtime-ktx = { module = "androidx.lifecycle:lifecycle-runtime-ktx", version.ref = "lifecycle" }
androidx-lifecycle-viewmodel-compose = { module = "androidx.lifecycle:lifecycle-viewmodel-compose", version.ref = "lifecycle" }
androidx-activity-compose = { module = "androidx.activity:activity-compose", version.ref = "activityCompose" }
compose-bom = { module = "androidx.compose:compose-bom", version.ref = "composeBom" }
compose-ui = { module = "androidx.compose.ui:ui" }
compose-ui-tooling = { module = "androidx.compose.ui:ui-tooling" }
compose-ui-tooling-preview = { module = "androidx.compose.ui:ui-tooling-preview" }
compose-material3 = { module = "androidx.compose.material3:material3" }
compose-material3-adaptive = { module = "androidx.compose.material3.adaptive:adaptive", version.ref = "adaptive" }
compose-material3-adaptive-layout = { module = "androidx.compose.material3.adaptive:adaptive-layout", version.ref = "adaptive" }
compose-material3-adaptive-navigation = { module = "androidx.compose.material3.adaptive:adaptive-navigation", version.ref = "adaptive" }
compose-material-icons-extended = { module = "androidx.compose.material:material-icons-extended" }
navigation-compose = { module = "androidx.navigation:navigation-compose", version.ref = "navigation" }
hilt-android = { module = "com.google.dagger:hilt-android", version.ref = "hilt" }
hilt-compiler = { module = "com.google.dagger:hilt-android-compiler", version.ref = "hilt" }
hilt-navigation-compose = { module = "androidx.hilt:hilt-navigation-compose", version = "1.2.0" }
retrofit = { module = "com.squareup.retrofit2:retrofit", version.ref = "retrofit" }
okhttp = { module = "com.squareup.okhttp3:okhttp", version.ref = "okhttp" }
okhttp-logging = { module = "com.squareup.okhttp3:logging-interceptor", version.ref = "okhttp" }
kotlinx-serialization-json = { module = "org.jetbrains.kotlinx:kotlinx-serialization-json", version.ref = "serialization" }
retrofit-kotlinx-serialization = { module = "com.jakewharton.retrofit:retrofit2-kotlinx-serialization-converter", version.ref = "retrofitSerialization" }
androidx-security-crypto = { module = "androidx.security:security-crypto", version.ref = "securityCrypto" }
androidx-datastore-preferences = { module = "androidx.datastore:datastore-preferences", version.ref = "datastore" }
coil-compose = { module = "io.coil-kt:coil-compose", version.ref = "coil" }
firebase-bom = { module = "com.google.firebase:firebase-bom", version.ref = "firebaseBom" }
firebase-messaging = { module = "com.google.firebase:firebase-messaging-ktx" }
junit = { module = "junit:junit", version.ref = "junit" }
robolectric = { module = "org.robolectric:robolectric", version.ref = "robolectric" }
kotlinx-coroutines-test = { module = "org.jetbrains.kotlinx:kotlinx-coroutines-test", version.ref = "coroutinesTest" }
androidx-test-ext-junit = { module = "androidx.test.ext:junit", version.ref = "androidxTestExt" }
espresso-core = { module = "androidx.test.espresso:espresso-core", version.ref = "espresso" }

[plugins]
android-application = { id = "com.android.application", version.ref = "agp" }
android-library = { id = "com.android.library", version.ref = "agp" }
kotlin-android = { id = "org.jetbrains.kotlin.android", version.ref = "kotlin" }
kotlin-serialization = { id = "org.jetbrains.kotlin.plugin.serialization", version.ref = "kotlin" }
compose-compiler = { id = "org.jetbrains.kotlin.plugin.compose", version.ref = "kotlin" }
hilt = { id = "com.google.dagger.hilt.android", version.ref = "hilt" }
ksp = { id = "com.google.devtools.ksp", version.ref = "ksp" }
```

- [ ] **Step 4: Write root `build.gradle.kts`**

```kotlin
plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.android.library) apply false
    alias(libs.plugins.kotlin.android) apply false
    alias(libs.plugins.kotlin.serialization) apply false
    alias(libs.plugins.compose.compiler) apply false
    alias(libs.plugins.hilt) apply false
    alias(libs.plugins.ksp) apply false
}
```

- [ ] **Step 5: Write `gradle.properties`**

```properties
org.gradle.jvmargs=-Xmx4g -Dfile.encoding=UTF-8
org.gradle.parallel=true
org.gradle.caching=true
android.useAndroidX=true
android.nonTransitiveRClass=true
kotlin.code.style=official
```

- [ ] **Step 6: Write `.gitignore`**

```
*.iml
.gradle/
/local.properties
/.idea/
/build/
*/build/
/captures/
.externalNativeBuild
.cxx/
keystore.properties
*.jks
*.keystore
/app/google-services.json
```

- [ ] **Step 7: Create `local.properties` (machine-specific, git-ignored)**

```bash
echo "sdk.dir=/Users/m3air/Library/Android/sdk" > android/connected-care-native/local.properties
```

- [ ] **Step 8: Verify Gradle resolves (no modules built yet — expect "projects" listing)**

```bash
cd android/connected-care-native
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew projects --no-daemon
```
Expected: lists `:app`, `:core:designsystem`, … without error. (App/module build files come next, so don't build yet.)

- [ ] **Step 9: Commit**

```bash
git add android/connected-care-native/settings.gradle.kts android/connected-care-native/build.gradle.kts android/connected-care-native/gradle.properties android/connected-care-native/gradle android/connected-care-native/.gitignore android/connected-care-native/gradlew android/connected-care-native/gradlew.bat
git commit -m "chore(android-native): gradle skeleton + version catalog"
```

---

## Task 2: `:core:model` — Session & User DTOs (TDD)

**Files:**
- Create: `core/model/build.gradle.kts`
- Create: `core/model/src/main/java/health/connectedcare/native/model/User.kt`
- Create: `core/model/src/main/java/health/connectedcare/native/model/Session.kt`
- Test: `core/model/src/test/java/health/connectedcare/native/model/SessionTest.kt`

- [ ] **Step 1: `core/model/build.gradle.kts`**

```kotlin
plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.serialization)
}
android {
    namespace = "health.connectedcare.native.model"
    compileSdk = 35
    defaultConfig { minSdk = 26 }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
}
dependencies {
    implementation(libs.kotlinx.serialization.json)
    testImplementation(libs.junit)
}
```

- [ ] **Step 2: Write the failing test**

```kotlin
package health.connectedcare.native.model
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Test

class SessionTest {
    @Test fun decodes_login_response_into_session() {
        val raw = """{"accessToken":"jwt123","user":{"id":"u1","name":"Dr A","role":"doctor","phone":"+8801700000000"},"home":"/app/dashboard"}"""
        val r = Json { ignoreUnknownKeys = true }.decodeFromString(LoginResponse.serializer(), raw)
        assertEquals("jwt123", r.accessToken)
        assertEquals(UserRole.DOCTOR, r.user.role)
        assertEquals("/app/dashboard", r.home)
    }
}
```

- [ ] **Step 3: Run test — expect FAIL (types undefined)**

```bash
cd android/connected-care-native
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :core:model:testDebugUnitTest --tests "*SessionTest" --no-daemon
```
Expected: compile failure — `LoginResponse`, `UserRole` unresolved.

- [ ] **Step 4: Write `User.kt`**

```kotlin
package health.connectedcare.native.model
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
enum class UserRole {
    @SerialName("doctor") DOCTOR,
    @SerialName("assistant") ASSISTANT,
    @SerialName("admin") ADMIN,
    @SerialName("patient") PATIENT,
    @SerialName("org_owner") ORG_OWNER,
    @SerialName("backend_admin") BACKEND_ADMIN,
}

@Serializable
data class User(
    val id: String,
    val name: String? = null,
    val role: UserRole,
    val phone: String? = null,
    val email: String? = null,
    val organizationId: String? = null,
)
```

- [ ] **Step 5: Write `Session.kt`**

```kotlin
package health.connectedcare.native.model
import kotlinx.serialization.Serializable

@Serializable
data class LoginResponse(
    val accessToken: String,
    val user: User,
    val home: String? = null,
)

/** Persisted session = token + user, decoupled from transport DTO. */
@Serializable
data class Session(val token: String, val user: User)
```

- [ ] **Step 6: Run test — expect PASS**

```bash
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :core:model:testDebugUnitTest --tests "*SessionTest" --no-daemon
```
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add android/connected-care-native/core/model
git commit -m "feat(android-native): core:model Session/User DTOs"
```

---

## Task 3: `:core:network` — ApiResult + error adapter (TDD)

**Files:**
- Create: `core/network/build.gradle.kts`
- Create: `core/network/src/main/java/health/connectedcare/native/network/ApiResult.kt`
- Create: `core/network/src/main/java/health/connectedcare/native/network/ApiException.kt`
- Create: `core/network/src/main/java/health/connectedcare/native/network/ErrorBody.kt`
- Create: `core/network/src/main/java/health/connectedcare/native/network/AuthInterceptor.kt`
- Create: `core/network/src/main/java/health/connectedcare/native/network/ApiClient.kt`
- Create: `core/network/src/main/java/health/connectedcare/native/network/TokenProvider.kt`
- Test: `core/network/src/test/java/health/connectedcare/native/network/ErrorBodyTest.kt`
- Test: `core/network/src/test/java/health/connectedcare/native/network/AuthInterceptorTest.kt`

- [ ] **Step 1: `core/network/build.gradle.kts`**

```kotlin
plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.serialization)
}
android {
    namespace = "health.connectedcare.native.network"
    compileSdk = 35
    defaultConfig { minSdk = 26 }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
    testOptions { unitTests { isReturnDefaultValues = true } }
}
dependencies {
    api(libs.retrofit)
    api(libs.okhttp)
    implementation(libs.okhttp.logging)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.retrofit.kotlinx.serialization)
    testImplementation(libs.junit)
    testImplementation("com.squareup.okhttp3:mockwebserver:4.12.0")
}
```

- [ ] **Step 2: Write failing test for `ErrorBody` parsing**

```kotlin
package health.connectedcare.native.network
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Test

class ErrorBodyTest {
    @Test fun parses_unified_error_envelope() {
        val raw = """{"error":{"code":"BAD_REQUEST","message":"Invalid contact"}}"""
        val e = ErrorBody.parse(Json, raw)
        assertEquals("BAD_REQUEST", e?.code)
        assertEquals("Invalid contact", e?.message)
    }
    @Test fun returns_null_for_non_envelope() {
        assertEquals(null, ErrorBody.parse(Json, "not json"))
    }
}
```

- [ ] **Step 3: Run — expect FAIL**

```bash
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :core:network:testDebugUnitTest --tests "*ErrorBodyTest" --no-daemon
```
Expected: FAIL — `ErrorBody` unresolved.

- [ ] **Step 4: Write `ErrorBody.kt`**

```kotlin
package health.connectedcare.native.network
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

@Serializable data class ErrorEnvelope(val error: ErrorBody)
@Serializable data class ErrorBody(val code: String, val message: String) {
    companion object {
        fun parse(json: Json, raw: String): ErrorBody? = runCatching {
            json.decodeFromString(ErrorEnvelope.serializer(), raw).error
        }.getOrNull()
    }
}
```

- [ ] **Step 5: Write `ApiException.kt` + `ApiResult.kt`**

```kotlin
// ApiException.kt
package health.connectedcare.native.network
class ApiException(val code: String, override val message: String, val status: Int) : Exception(message)
```
```kotlin
// ApiResult.kt
package health.connectedcare.native.network
sealed interface ApiResult<out T> {
    data class Success<T>(val data: T) : ApiResult<T>
    data class Failure(val error: ApiException) : ApiResult<Nothing>
}
```

- [ ] **Step 6: Write `TokenProvider.kt` + `AuthInterceptor.kt`**

```kotlin
// TokenProvider.kt — :core:auth implements this; keeps network independent of auth module
package health.connectedcare.native.network
fun interface TokenProvider { fun currentToken(): String? }
fun interface UnauthorizedHandler { fun onUnauthorized() }
```
```kotlin
// AuthInterceptor.kt
package health.connectedcare.native.network
import okhttp3.Interceptor
import okhttp3.Response

class AuthInterceptor(
    private val tokenProvider: TokenProvider,
    private val onUnauthorized: UnauthorizedHandler,
) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val token = tokenProvider.currentToken()
        val req = if (token != null)
            chain.request().newBuilder().addHeader("Authorization", "Bearer $token").build()
        else chain.request()
        val res = chain.proceed(req)
        if (res.code == 401) onUnauthorized.onUnauthorized()
        return res
    }
}
```

- [ ] **Step 7: Write `AuthInterceptorTest.kt` (MockWebServer)**

```kotlin
package health.connectedcare.native.network
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class AuthInterceptorTest {
    @Test fun attaches_bearer_and_signals_401() {
        val server = MockWebServer().apply { enqueue(MockResponse().setResponseCode(401)) ; start() }
        var unauthorized = false
        val client = OkHttpClient.Builder()
            .addInterceptor(AuthInterceptor({ "tok" }, { unauthorized = true })).build()
        val res = client.newCall(Request.Builder().url(server.url("/me")).build()).execute()
        val recorded = server.takeRequest()
        assertEquals("Bearer tok", recorded.getHeader("Authorization"))
        assertTrue(unauthorized)
        res.close(); server.shutdown()
    }
}
```

- [ ] **Step 8: Write `ApiClient.kt`**

```kotlin
package health.connectedcare.native.network
import com.jakewharton.retrofit2.converter.kotlinx.serialization.asConverterFactory
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import retrofit2.Retrofit

object ApiClient {
    const val BASE_URL = "https://drchamber-api.vercel.app/api/v1/"
    val json = Json { ignoreUnknownKeys = true; explicitNulls = false }

    fun retrofit(okHttp: OkHttpClient): Retrofit = Retrofit.Builder()
        .baseUrl(BASE_URL)
        .client(okHttp)
        .addConverterFactory(json.asConverterFactory("application/json".toMediaType()))
        .build()
}
```

- [ ] **Step 9: Run all network tests — expect PASS**

```bash
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :core:network:testDebugUnitTest --no-daemon
```
Expected: PASS (ErrorBodyTest + AuthInterceptorTest).

- [ ] **Step 10: Commit**

```bash
git add android/connected-care-native/core/network
git commit -m "feat(android-native): core:network ApiClient + AuthInterceptor + error model"
```

---

## Task 4: `:core:auth` — SessionStore + AuthState (TDD, Robolectric)

**Files:**
- Create: `core/auth/build.gradle.kts`
- Create: `core/auth/src/main/java/health/connectedcare/native/auth/SessionStore.kt`
- Create: `core/auth/src/main/java/health/connectedcare/native/auth/AuthState.kt`
- Test: `core/auth/src/test/java/health/connectedcare/native/auth/SessionStoreTest.kt`

- [ ] **Step 1: `core/auth/build.gradle.kts`** (Robolectric for `Context`)

```kotlin
plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.serialization)
}
android {
    namespace = "health.connectedcare.native.auth"
    compileSdk = 35
    defaultConfig { minSdk = 26 }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
    testOptions { unitTests { isIncludeAndroidResources = true } }
}
dependencies {
    api(project(":core:model"))
    api(project(":core:network"))
    implementation(libs.androidx.security.crypto)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.kotlinx.coroutines.test) // for StateFlow in main? no: move to test
    testImplementation(libs.junit)
    testImplementation(libs.robolectric)
    testImplementation(libs.kotlinx.coroutines.test)
}
```
(Note: remove the stray main `kotlinx.coroutines.test` line — coroutines core comes transitively via lifecycle later; for AuthState use `kotlinx-coroutines-core`. Add `implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")`.)

- [ ] **Step 2: Write failing `SessionStoreTest` (Robolectric)**

```kotlin
package health.connectedcare.native.auth
import androidx.test.core.app.ApplicationProvider
import health.connectedcare.native.model.Session
import health.connectedcare.native.model.User
import health.connectedcare.native.model.UserRole
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class SessionStoreTest {
    private val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
    @Test fun saves_loads_clears_session() {
        val store = SessionStore(ctx)
        assertNull(store.load())
        val s = Session("jwt", User(id = "u1", name = "A", role = UserRole.DOCTOR))
        store.save(s)
        assertEquals("jwt", store.load()?.token)
        assertEquals(UserRole.DOCTOR, store.load()?.user?.role)
        store.clear()
        assertNull(store.load())
    }
}
```

- [ ] **Step 3: Run — expect FAIL**

```bash
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :core:auth:testDebugUnitTest --tests "*SessionStoreTest" --no-daemon
```
Expected: FAIL — `SessionStore` unresolved.

- [ ] **Step 4: Write `SessionStore.kt`**

```kotlin
package health.connectedcare.native.auth
import android.content.Context
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import health.connectedcare.native.model.Session
import kotlinx.serialization.json.Json

class SessionStore(context: Context) {
    private val json = Json { ignoreUnknownKeys = true; explicitNulls = false }
    private val prefs = EncryptedSharedPreferences.create(
        context,
        "cc_native_session",
        MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build(),
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
    )
    fun save(session: Session) =
        prefs.edit().putString(KEY, json.encodeToString(Session.serializer(), session)).apply()
    fun load(): Session? = prefs.getString(KEY, null)?.let {
        runCatching { json.decodeFromString(Session.serializer(), it) }.getOrNull()
    }
    fun token(): String? = load()?.token
    fun clear() = prefs.edit().clear().apply()
    companion object { private const val KEY = "session" }
}
```

- [ ] **Step 5: Write `AuthState.kt`**

```kotlin
package health.connectedcare.native.auth
import health.connectedcare.native.model.Session
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/** Single source of truth for auth; RootNavHost observes [session]. */
class AuthState(private val store: SessionStore) {
    private val _session = MutableStateFlow(store.load())
    val session: StateFlow<Session?> = _session.asStateFlow()
    fun set(session: Session) { store.save(session); _session.value = session }
    fun clear() { store.clear(); _session.value = null }
    fun token(): String? = store.token()
}
```

- [ ] **Step 6: Run — expect PASS**

```bash
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :core:auth:testDebugUnitTest --no-daemon
```
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add android/connected-care-native/core/auth
git commit -m "feat(android-native): core:auth SessionStore + AuthState"
```

---

## Task 5: `:core:common` — formatters + LanguageManager (TDD)

**Files:**
- Create: `core/common/build.gradle.kts`
- Create: `core/common/src/main/java/health/connectedcare/native/common/PhoneFormatter.kt`
- Create: `core/common/src/main/java/health/connectedcare/native/common/LanguageManager.kt`
- Test: `core/common/src/test/java/health/connectedcare/native/common/PhoneFormatterTest.kt`

- [ ] **Step 1: `core/common/build.gradle.kts`**

```kotlin
plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.android)
}
android {
    namespace = "health.connectedcare.native.common"
    compileSdk = 35
    defaultConfig { minSdk = 26 }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
}
dependencies {
    implementation(libs.androidx.appcompat)
    implementation(libs.androidx.datastore.preferences)
    testImplementation(libs.junit)
}
```

- [ ] **Step 2: Failing test for BD phone formatting**

```kotlin
package health.connectedcare.native.common
import org.junit.Assert.assertEquals
import org.junit.Test
class PhoneFormatterTest {
    @Test fun normalizes_bd_numbers() {
        assertEquals("+8801700000000", PhoneFormatter.normalizeBd("01700000000"))
        assertEquals("+8801700000000", PhoneFormatter.normalizeBd("+8801700000000"))
        assertEquals("+8801700000000", PhoneFormatter.normalizeBd("8801700000000"))
    }
}
```

- [ ] **Step 3: Run — expect FAIL**

```bash
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :core:common:testDebugUnitTest --tests "*PhoneFormatterTest" --no-daemon
```
Expected: FAIL.

- [ ] **Step 4: Write `PhoneFormatter.kt`**

```kotlin
package health.connectedcare.native.common
object PhoneFormatter {
    /** Bangladesh: produce +8801XXXXXXXXX from 01…, 8801…, or +8801… input. */
    fun normalizeBd(input: String): String {
        val digits = input.filter { it.isDigit() }
        return when {
            digits.startsWith("8801") -> "+$digits"
            digits.startsWith("01") -> "+88$digits"
            digits.startsWith("1") && digits.length == 10 -> "+880$digits"
            else -> if (input.startsWith("+")) input else "+$digits"
        }
    }
}
```

- [ ] **Step 5: Write `LanguageManager.kt`**

```kotlin
package health.connectedcare.native.common
import androidx.appcompat.app.AppCompatDelegate
import androidx.core.os.LocaleListCompat

enum class AppLang(val tag: String) { EN("en"), BN("bn") }

object LanguageManager {
    fun apply(lang: AppLang) {
        AppCompatDelegate.setApplicationLocales(LocaleListCompat.forLanguageTags(lang.tag))
    }
    fun current(): AppLang =
        if (AppCompatDelegate.getApplicationLocales().toLanguageTags().startsWith("bn")) AppLang.BN else AppLang.EN
}
```

- [ ] **Step 6: Run — expect PASS; Step 7: Commit**

```bash
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :core:common:testDebugUnitTest --no-daemon
git add android/connected-care-native/core/common
git commit -m "feat(android-native): core:common PhoneFormatter + LanguageManager"
```

---

## Task 6: `:core:designsystem` — tokens, theme, CcButton (TDD on tokens)

**Files:**
- Create: `core/designsystem/build.gradle.kts`
- Create: `.../designsystem/theme/CcColor.kt`, `CcSpacing.kt`, `CcShape.kt`, `CcType.kt`, `CcTheme.kt`, `LocalPortalAccent.kt`
- Create: `.../designsystem/component/CcButton.kt`, `CcCard.kt`, `CcBadge.kt`, `CcTextField.kt`
- Test: `core/designsystem/src/test/java/.../theme/PortalAccentTest.kt`

- [ ] **Step 1: `core/designsystem/build.gradle.kts`**

```kotlin
plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.compose.compiler)
}
android {
    namespace = "health.connectedcare.native.designsystem"
    compileSdk = 35
    defaultConfig { minSdk = 26 }
    buildFeatures { compose = true }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
}
dependencies {
    implementation(platform(libs.compose.bom))
    api(libs.compose.ui)
    api(libs.compose.material3)
    api(libs.compose.ui.tooling.preview)
    debugImplementation(libs.compose.ui.tooling)
    implementation(libs.compose.material.icons.extended)
    testImplementation(libs.junit)
}
```

- [ ] **Step 2: Write `CcColor.kt` (light + dark token objects)** — values from spec §2.

```kotlin
package health.connectedcare.native.designsystem.theme
import androidx.compose.ui.graphics.Color

data class CcColors(
    val primary: Color, val primaryDark: Color, val heading: Color, val text: Color,
    val muted: Color, val bg: Color, val bgSoft: Color, val surface: Color, val border: Color,
    val success: Color, val danger: Color, val orange: Color,
    val mint: Color, val blue: Color, val pink: Color, val yellow: Color, val cta: Color,
)

val CcLight = CcColors(
    primary = Color(0xFF252B60), primaryDark = Color(0xFF13122A), heading = Color(0xFF20275A),
    text = Color(0xFF4F5177), muted = Color(0xFF7E85A2), bg = Color(0xFFFFFFFF), bgSoft = Color(0xFFF5F7FA),
    surface = Color(0xFFEEF1F5), border = Color(0xFFDCE3EA), success = Color(0xFF22C55E),
    danger = Color(0xFFEF4444), orange = Color(0xFFFF7A3D), mint = Color(0xFFA6CCC1),
    blue = Color(0xFF8CB9F3), pink = Color(0xFFE6C3CC), yellow = Color(0xFFEDD768), cta = Color(0xFFF3C4D5),
)
val CcDark = CcColors(
    primary = Color(0xFF9BB4F0), primaryDark = Color(0xFF0F1117), heading = Color(0xFFE8ECF4),
    text = Color(0xFFC5CBE0), muted = Color(0xFF8B93B0), bg = Color(0xFF141820), bgSoft = Color(0xFF1A2030),
    surface = Color(0xFF222A3C), border = Color(0xFF2E3850), success = Color(0xFF4ADE80),
    danger = Color(0xFFF87171), orange = Color(0xFFFB923C), mint = Color(0xFFA6CCC1),
    blue = Color(0xFF8CB9F3), pink = Color(0xFFE6C3CC), yellow = Color(0xFFEDD768), cta = Color(0xFFF3C4D5),
)
```

- [ ] **Step 3: Write `LocalPortalAccent.kt` (per-portal accent from spec §2)**

```kotlin
package health.connectedcare.native.designsystem.theme
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

enum class Portal { DOCTOR, ASSISTANT, ADMIN, BACKEND, PATIENT, PUBLIC }
data class PortalAccent(val primary: Color, val primaryDark: Color, val tintPrimary: Color)

fun accentFor(portal: Portal): PortalAccent = when (portal) {
    Portal.DOCTOR    -> PortalAccent(Color(0xFF2563A8), Color(0xFF14213D), Color(0xFFE7F0FD))
    Portal.ASSISTANT -> PortalAccent(Color(0xFF1F7A63), Color(0xFF0E2A23), Color(0xFFE1F2EC))
    Portal.ADMIN     -> PortalAccent(Color(0xFF97701A), Color(0xFF2A2310), Color(0xFFFAF2D9))
    Portal.BACKEND   -> PortalAccent(Color(0xFF5B3FB5), Color(0xFF1C1340), Color(0xFFECE6FA))
    Portal.PATIENT   -> PortalAccent(Color(0xFFB23A66), Color(0xFF2C1320), Color(0xFFFAE9F0))
    Portal.PUBLIC    -> PortalAccent(Color(0xFF252B60), Color(0xFF13122A), Color(0xFFE7EAF6))
}
val LocalPortalAccent = staticCompositionLocalOf { accentFor(Portal.PUBLIC) }
val LocalCcColors = staticCompositionLocalOf { CcLight }
```

- [ ] **Step 4: Failing token test**

```kotlin
package health.connectedcare.native.designsystem.theme
import org.junit.Assert.assertEquals
import org.junit.Test
class PortalAccentTest {
    @Test fun doctor_accent_matches_spec() {
        assertEquals(0xFF2563A8.toInt().toLong() and 0xFFFFFFFF, accentFor(Portal.DOCTOR).primary.value.toLong() ushr 32 and 0xFFFFFFFF)
    }
    @Test fun all_portals_have_distinct_primary() {
        val primaries = Portal.entries.map { accentFor(it).primary }
        assertEquals(primaries.size, primaries.toSet().size)
    }
}
```
(If the bit-twiddle assert is brittle, simplify to the distinctness test only.)

- [ ] **Step 5: Run — expect FAIL then implement passes**

```bash
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :core:designsystem:testDebugUnitTest --no-daemon
```

- [ ] **Step 6: Write `CcSpacing.kt`, `CcShape.kt`, `CcType.kt`, `CcTheme.kt`**

```kotlin
// CcSpacing.kt
package health.connectedcare.native.designsystem.theme
import androidx.compose.ui.unit.dp
object CcSpacing { val xs=8.dp; val sm=12.dp; val md=16.dp; val lg=20.dp; val xl=24.dp; val xxl=32.dp; val xxxl=40.dp }
```
```kotlin
// CcShape.kt
package health.connectedcare.native.designsystem.theme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.unit.dp
object CcShape { val btn=RoundedCornerShape(8.dp); val card=RoundedCornerShape(12.dp); val modal=RoundedCornerShape(16.dp); val input=RoundedCornerShape(8.dp); val pill=RoundedCornerShape(999.dp) }
```
```kotlin
// CcType.kt — Inter/Hind Siliguri registered in app res/font; here expose sizes
package health.connectedcare.native.designsystem.theme
import androidx.compose.material3.Typography
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
val CcTypography = Typography(
    headlineLarge = TextStyle(fontSize = 26.sp, fontWeight = FontWeight.SemiBold),
    titleLarge = TextStyle(fontSize = 24.sp, fontWeight = FontWeight.SemiBold),
    titleMedium = TextStyle(fontSize = 15.sp, fontWeight = FontWeight.SemiBold),
    bodyMedium = TextStyle(fontSize = 14.sp, lineHeight = 21.sp),
    bodySmall = TextStyle(fontSize = 12.5.sp),
    labelSmall = TextStyle(fontSize = 11.5.sp),
)
```
```kotlin
// CcTheme.kt
package health.connectedcare.native.designsystem.theme
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider

@Composable
fun CcTheme(
    portal: Portal = Portal.PUBLIC,
    dark: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    val cc = if (dark) CcDark else CcLight
    val accent = accentFor(portal)
    val scheme = if (dark)
        darkColorScheme(primary = accent.primary, background = cc.bg, surface = cc.surface, error = cc.danger)
    else
        lightColorScheme(primary = accent.primary, background = cc.bg, surface = cc.surface, error = cc.danger)
    CompositionLocalProvider(LocalCcColors provides cc, LocalPortalAccent provides accent) {
        MaterialTheme(colorScheme = scheme, typography = CcTypography, content = content)
    }
}
```

- [ ] **Step 7: Write `CcButton.kt` (primary/ghost/soft/cta · sm/def/lg)**

```kotlin
package health.connectedcare.native.designsystem.component
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import health.connectedcare.native.designsystem.theme.CcShape
import health.connectedcare.native.designsystem.theme.LocalPortalAccent

enum class CcButtonSize { SM, DEF, LG }

@Composable
fun CcButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, size: CcButtonSize = CcButtonSize.DEF, enabled: Boolean = true) {
    val accent = LocalPortalAccent.current
    val pad = when (size) {
        CcButtonSize.SM -> PaddingValues(horizontal = 12.dp, vertical = 6.dp)
        CcButtonSize.DEF -> PaddingValues(horizontal = 16.dp, vertical = 10.dp)
        CcButtonSize.LG -> PaddingValues(horizontal = 20.dp, vertical = 14.dp)
    }
    Button(onClick = onClick, enabled = enabled, modifier = modifier, shape = CcShape.btn,
        colors = ButtonDefaults.buttonColors(containerColor = accent.primary), contentPadding = pad) { Text(text) }
}
```
(Write `CcCard.kt`, `CcBadge.kt`, `CcTextField.kt` analogously — card r12 + 1dp border + shadow; badge tint bg + 7dp dot + label; text field 1dp border + 3dp focus ring. Keep each in its own file.)

- [ ] **Step 8: Run tests + commit**

```bash
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :core:designsystem:testDebugUnitTest --no-daemon
git add android/connected-care-native/core/designsystem
git commit -m "feat(android-native): core:designsystem tokens + theme + base components"
```

---

## Task 7: `:core:ui` adaptive scaffold skeleton

**Files:**
- Create: `core/ui/build.gradle.kts` (depends `:core:designsystem`, adaptive libs)
- Create: `.../ui/shell/PortalScaffold.kt` — phone `NavigationBar` / medium+ `NavigationRail`, driven by `WindowSizeClass`.
- Create: `.../ui/shell/NavItem.kt` — `data class NavItem(route, labelRes, icon)`.

- [ ] **Step 1: build.gradle.kts** — same library template + `implementation(platform(libs.compose.bom))`, `implementation(libs.compose.material3.adaptive*)`, `implementation(project(":core:designsystem"))`, `implementation("androidx.compose.material3:material3-window-size-class")`.

- [ ] **Step 2: Write `NavItem.kt` + `PortalScaffold.kt`** (selectedRoute + items + content slot; switch on `WindowWidthSizeClass`). Keep it a pure layout shell — no portal logic.

- [ ] **Step 3: Build module + commit**

```bash
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :core:ui:assembleDebug --no-daemon
git add android/connected-care-native/core/ui
git commit -m "feat(android-native): core:ui adaptive PortalScaffold skeleton"
```

---

## Task 8: `:core:data` base scaffolding

**Files:**
- Create: `core/data/build.gradle.kts` (depends `:core:network`, `:core:model`, Hilt)
- Create: `.../data/di/NetworkModule.kt` — Hilt module providing `OkHttpClient` (with `AuthInterceptor`), `Retrofit`, `Json`.
- Create: `.../data/di/AuthBindings.kt` — provide `SessionStore`, `AuthState`, bind `TokenProvider`/`UnauthorizedHandler` to `AuthState`.

- [ ] **Step 1: build.gradle.kts** — library + `alias(libs.plugins.hilt)` + `alias(libs.plugins.ksp)`; deps: `project(":core:network")`, `project(":core:auth")`, `libs.hilt.android`, `ksp(libs.hilt.compiler)`.

- [ ] **Step 2: Write `NetworkModule.kt`**

```kotlin
package health.connectedcare.native.data.di
import dagger.Module; import dagger.Provides; import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import health.connectedcare.native.auth.AuthState
import health.connectedcare.native.network.*
import okhttp3.OkHttpClient
import retrofit2.Retrofit
import javax.inject.Singleton

@Module @InstallIn(SingletonComponent::class)
object NetworkModule {
    @Provides @Singleton fun okHttp(auth: AuthState): OkHttpClient =
        OkHttpClient.Builder()
            .addInterceptor(AuthInterceptor({ auth.token() }, { auth.clear() }))
            .build()
    @Provides @Singleton fun retrofit(client: OkHttpClient): Retrofit = ApiClient.retrofit(client)
}
```

- [ ] **Step 3: Write `AuthBindings.kt`** — `@Provides @Singleton SessionStore(@ApplicationContext)` and `AuthState(store)`.

- [ ] **Step 4: Build + commit**

```bash
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :core:data:assembleDebug --no-daemon
git add android/connected-care-native/core/data
git commit -m "feat(android-native): core:data Hilt network + auth bindings"
```

---

## Task 9: `:app` — Application, MainActivity, SmokeScreen → first APK

**Files:**
- Create: `app/build.gradle.kts`, `app/proguard-rules.pro`
- Create: `app/src/main/AndroidManifest.xml`
- Create: `.../native/ConnectedCareApplication.kt`, `MainActivity.kt`, `RootNavHost.kt`, `SmokeScreen.kt`
- Create: `app/src/main/res/values/strings.xml`, `values-bn/strings.xml`, `values/themes.xml`
- Test: `app/src/test/java/.../SmokeTest.kt`

- [ ] **Step 1: `app/build.gradle.kts`** (application + compose + hilt + ksp; signing config reads keystore.properties)

```kotlin
import java.util.Properties
plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.compose.compiler)
    alias(libs.plugins.hilt)
    alias(libs.plugins.ksp)
}
val keystoreProps = Properties().apply {
    val f = rootProject.file("keystore.properties"); if (f.exists()) f.inputStream().use { load(it) }
}
android {
    namespace = "health.connectedcare.native"
    compileSdk = 35
    defaultConfig {
        applicationId = "health.connectedcare.native"
        minSdk = 26; targetSdk = 35
        versionCode = 1; versionName = "1.0.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }
    signingConfigs {
        if (keystoreProps.getProperty("storeFile") != null) create("release") {
            storeFile = file(keystoreProps.getProperty("storeFile"))
            storePassword = keystoreProps.getProperty("storePassword")
            keyAlias = keystoreProps.getProperty("keyAlias")
            keyPassword = keystoreProps.getProperty("keyPassword")
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = true; isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (keystoreProps.getProperty("storeFile") != null) signingConfig = signingConfigs.getByName("release")
        }
    }
    buildFeatures { compose = true }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
}
dependencies {
    implementation(project(":core:designsystem")); implementation(project(":core:ui"))
    implementation(project(":core:data")); implementation(project(":core:auth"))
    implementation(project(":core:model")); implementation(project(":core:common"))
    implementation(platform(libs.compose.bom))
    implementation(libs.compose.ui); implementation(libs.compose.material3)
    implementation(libs.androidx.activity.compose); implementation(libs.navigation.compose)
    implementation(libs.androidx.lifecycle.runtime.ktx); implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.core.ktx); implementation(libs.androidx.appcompat)
    implementation(libs.hilt.android); ksp(libs.hilt.compiler); implementation(libs.hilt.navigation.compose)
    implementation(platform(libs.firebase.bom)); implementation(libs.firebase.messaging)
    debugImplementation(libs.compose.ui.tooling)
    testImplementation(libs.junit)
    androidTestImplementation(libs.androidx.test.ext.junit); androidTestImplementation(libs.espresso.core)
}
```

- [ ] **Step 2: `AndroidManifest.xml`** — `<application android:name=".ConnectedCareApplication" ...>` with single `MainActivity` (exported, LAUNCHER), `INTERNET` + `POST_NOTIFICATIONS` permissions, `usesCleartextTraffic=false`.

- [ ] **Step 3: `ConnectedCareApplication.kt`**

```kotlin
package health.connectedcare.native
import android.app.Application
import dagger.hilt.android.HiltAndroidApp
@HiltAndroidApp class ConnectedCareApplication : Application()
```

- [ ] **Step 4: `SmokeScreen.kt`** — proves theme + accent render.

```kotlin
package health.connectedcare.native
import androidx.compose.foundation.layout.*
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import health.connectedcare.native.designsystem.component.CcButton
import health.connectedcare.native.designsystem.theme.CcSpacing

@Composable
fun SmokeScreen() {
    Column(Modifier.fillMaxSize().padding(CcSpacing.xl), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("Connected Care — Native")
        CcButton(text = "It builds", onClick = {})
    }
}
```

- [ ] **Step 5: `RootNavHost.kt`** — observes `AuthState.session`; for P0 just shows `SmokeScreen` (routing fleshed out in P1).

```kotlin
package health.connectedcare.native
import androidx.compose.runtime.Composable
import health.connectedcare.native.designsystem.theme.CcTheme
@Composable fun RootNavHost() { CcTheme { SmokeScreen() } }
```

- [ ] **Step 6: `MainActivity.kt`** (edge-to-edge, Hilt entry)

```kotlin
package health.connectedcare.native
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import dagger.hilt.android.AndroidEntryPoint
@AndroidEntryPoint class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState); enableEdgeToEdge()
        setContent { RootNavHost() }
    }
}
```

- [ ] **Step 7: strings.xml (en + bn) + themes.xml** — app_name "Connected Care", base `Theme.Material3.DayNight.NoActionBar` placeholder (Compose owns real theming). `values-bn/strings.xml` translates app_name.

- [ ] **Step 8: Build the DEBUG APK — first milestone**

```bash
cd android/connected-care-native
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :app:assembleDebug --no-daemon
```
Expected: `BUILD SUCCESSFUL`; artifact at `app/build/outputs/apk/debug/app-debug.apk`. (Firebase: if `google-services` plugin is added later, P0 keeps it out so no `google-services.json` is required to build. FCM wiring lands in P8.)

- [ ] **Step 9: Run unit tests across all modules**

```bash
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew testDebugUnitTest --no-daemon
```
Expected: all green.

- [ ] **Step 10: Commit**

```bash
git add android/connected-care-native/app
git commit -m "feat(android-native): app shell + smoke screen — builds debug APK"
```

---

## Task 10: Release wiring — signing template, AAB, npm scripts, copy artifact

**Files:**
- Create: `android/connected-care-native/keystore.properties.example`
- Create: `scripts/native-copy-artifact.mjs`
- Modify: root `package.json` (add `native:android:*` scripts)
- Create: `android/connected-care-native/README.md` (build/sideload/Play steps)
- Create: `android/connected-care-native/play/` metadata stubs (title/desc/release-notes/data-safety/review-account)

- [ ] **Step 1: `keystore.properties.example`**

```
storeFile=connected-care-upload.jks
storePassword=__SET_ME__
keyAlias=connected-care
keyPassword=__SET_ME__
```

- [ ] **Step 2: `scripts/native-copy-artifact.mjs`** — copies built APK/AAB into `releases/` with stable names.

```js
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const root = resolve(import.meta.dirname, '..');
const base = resolve(root, 'android/connected-care-native/app/build/outputs');
const map = {
  apk: [`${base}/apk/release/app-release.apk`, 'releases/Connected-Care-Native.apk'],
  aab: [`${base}/bundle/release/app-release.aab`, 'releases/Connected-Care-Native.aab'],
  debug: [`${base}/apk/debug/app-debug.apk`, 'releases/Connected-Care-Native-debug.apk'],
};
const kind = process.argv[2];
const [src, dst] = map[kind] || [];
if (!src) { console.error('usage: native-copy-artifact <apk|aab|debug>'); process.exit(1); }
if (!existsSync(src)) { console.error('missing artifact:', src); process.exit(1); }
mkdirSync(resolve(root, 'releases'), { recursive: true });
copyFileSync(src, resolve(root, dst));
console.log('copied →', dst);
```

- [ ] **Step 3: Root `package.json` scripts** (add, don't remove existing)

```json
"native:android": "open -a 'Android Studio' android/connected-care-native",
"native:android:debug": "cd android/connected-care-native && JAVA_HOME=\"/Applications/Android Studio.app/Contents/jbr/Contents/Home\" ./gradlew :app:assembleDebug && cd ../.. && node scripts/native-copy-artifact.mjs debug",
"native:android:apk": "cd android/connected-care-native && JAVA_HOME=\"/Applications/Android Studio.app/Contents/jbr/Contents/Home\" ./gradlew :app:assembleRelease && cd ../.. && node scripts/native-copy-artifact.mjs apk",
"native:android:aab": "cd android/connected-care-native && JAVA_HOME=\"/Applications/Android Studio.app/Contents/jbr/Contents/Home\" ./gradlew :app:bundleRelease && cd ../.. && node scripts/native-copy-artifact.mjs aab"
```

- [ ] **Step 4: Build debug APK via npm + confirm it lands in releases/**

```bash
npm run native:android:debug
ls -la releases/Connected-Care-Native-debug.apk
```
Expected: APK copied. (Release APK/AAB need `keystore.properties` + keystore — documented in README; build succeeds unsigned-skip if absent because signing config is conditional, but Play requires the signed AAB.)

- [ ] **Step 5: Write `android/connected-care-native/README.md`** — mirror spec §11: keystore gen, `npm run native:android:apk|aab`, `adb install -r`, Play Console checklist, SHA-1 for Firebase.

- [ ] **Step 6: Write `play/` stubs** — `listings/en-US/{title,short-description,full-description}.txt`, `release-notes/en-US/default.txt`, `data-safety.md`, `review-account.md`, `privacy-policy-url.txt`. Fill real copy in P8.

- [ ] **Step 7: Commit**

```bash
git add android/connected-care-native/keystore.properties.example android/connected-care-native/README.md android/connected-care-native/play scripts/native-copy-artifact.mjs package.json
git commit -m "build(android-native): signing template, AAB/APK npm scripts, Play metadata stubs"
```

---

## Self-Review

**Spec coverage (P0 scope):** ✔ multi-module + version catalog (T1) · ✔ models (T2) · ✔ networking + interceptor + error model (T3) · ✔ SessionStore/AuthState (T4) · ✔ common/L10n/formatters (T5) · ✔ design tokens/theme/components (T6) · ✔ adaptive scaffold (T7) · ✔ Hilt DI graph (T8) · ✔ app + first APK (T9) · ✔ signing/AAB/Play format (T10). Portal screens, FCM, payments, deep links = P1–P8 (out of P0 scope, by design).

**Placeholder scan:** keystore values use `__SET_ME__` (intentional template, never committed). Component siblings (CcCard/CcBadge/CcTextField) and `play/` copy described, not fully transcribed — acceptable: they follow the CcButton pattern + spec §11; flagged explicitly so executor writes them.

**Type consistency:** `AuthState.token()/clear()` used by `NetworkModule` AuthInterceptor (T8↔T3) ✔. `SessionStore.save/load/clear/token` consistent T4↔T8 ✔. `Portal`/`accentFor`/`LocalPortalAccent` consistent T6↔CcButton ✔. `LoginResponse`/`User`/`UserRole` consistent T2↔(P1) ✔. Namespaces all `health.connectedcare.native.*` ✔.

**Known risks:**
- `security-crypto:1.1.0-alpha06` is alpha (only stable option for EncryptedSharedPreferences). If it misbehaves, fallback = DataStore + Keystore AES/GCM wrapper (same `SessionStore` interface, swap internals — no caller change).
- `retrofit2-kotlinx-serialization-converter:1.0.0` ↔ Retrofit 2.11: compatible; if not, use Retrofit 2.9 or `kotlinx-serialization-converter` from Retrofit's own artifact.
- AGP 8.7.3 emits a Gradle 8.14 "tested up to 8.9" warning — non-fatal.

---

## Execution handoff

P1 (Auth + Public) plan to be written after P0 lands, reusing these modules. Remaining phase plans (P2–P8) follow the same per-portal structure.
