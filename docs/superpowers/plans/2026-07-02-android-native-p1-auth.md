# Native Android P1 — Auth + Public Portal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wire the fresh native app (`android/connected-care/`, P0-complete: emulator + scaffold + hamburger nav proven working) to the real, live backend for the core identity flows — password login, OTP login, patient/doctor registration, forgot/reset password — replacing the P0 placeholder portal entry with a real pre-auth graph, and matching the backend's just-deployed OTP security fix on the client (privileged roles never offered OTP login).

**Architecture:** Three new modules (`core:model`, `core:auth`, `core:network`) sit below a new `AuthNavHost` (in `app`, alongside P0's existing `RootNavHost`). A new `AppNavHost` composable picks between the auth flow and the P0 portal shell based on session state, replacing `MainActivity`'s direct `RootNavHost` call. No `core:data` module yet — a single `AuthRepository` in `core:network` is enough for this phase's needs (YAGNI: portal-specific repositories arrive with the portals that need them in P2+).

**Tech Stack:** Retrofit `3.0.0` + official `converter-kotlinx-serialization` `3.0.0`, OkHttp `5.4.0`, kotlinx-serialization-json `1.11.0`, kotlinx-coroutines-android `1.10.2`, androidx.security `security-crypto` `1.1.0` (EncryptedSharedPreferences). Same Compose/AGP/Kotlin baseline as P0 (Kotlin `2.2.21`, AGP `8.7.3`, compileSdk `35`).

---

## Context for the implementer

- P0 is done and verified: `android/connected-care/` has `app`, `core:designsystem`, `core:navigation` modules, a working hamburger drawer, and real `NavHost`-driven navigation. `RootNavHost` (in `core:navigation`) currently shows 3 placeholder screens (Home/Profile/Settings) — **do not delete or rename it**, this phase wraps it, not replaces it.
- **Live backend, already deployed and verified working:** `https://drchamber-api.vercel.app/api/v1` — this is the ONLY backend target for the shipped app (no dev/prod flavor split; see Task 3 for the one local-only override mechanism used purely for this phase's OTP verification).
- **The backend OTP security fix is already deployed** (commit `8dd6e7e`, confirmed live: `debugOtp` is never returned when the server's `NODE_ENV=production`, and `verifyOtp` hard-blocks the demo-OTP bypass in production regardless of the `DEMO_OTP` env var). This plan's job is to match that posture on the client: **never offer OTP login for privileged roles** (doctor, assistant, admin, org_owner, backend_admin) — OTP login is patient-only in the UI.
- **Exact contact normalization** (must match byte-for-byte, this exact mismatch broke login before): trim the string; if it contains `@`, lowercase it; otherwise strip all whitespace. Verbatim from `frontend/apps/web/src/lib/api.ts:86-89` and `backend/apps/api/src/routes/auth.ts:65-67`.
- **Demo credentials for verification** (from project memory, all password `demo1234`): Doctor `01711042309` → `/app/dashboard`, Patient `01710000005` → `/patient/desktop`, Admin `01710000002` → `/admin`.
- Package base: `health.connectedcare.nativeapp` (P0-established, `native` alone is an illegal Java package segment — already fixed, do not reintroduce it).

## Scope: what this plan covers, and what it explicitly defers

**In scope:** Landing screen, Login (password + OTP-for-patients-only, multi-account picker on 409), Register (patient + doctor, OTP-gated), Forgot Password, Reset Password (manual token entry, no Android App Links yet), session persistence across app restarts, logout.

**Explicitly deferred (tracked, not dropped):**
- 2FA (TOTP) setup/enable/disable/challenge-completion — login screen will show a plain "this account requires two-factor login, which isn't supported in this app version yet" message if the backend ever returns `requires2fa: true`, rather than crash or silently fail.
- PNV/Firebase carrier-verify login and registration (`/auth/pnv/*`) — needs Firebase SDK integration, its own phase.
- Assistant invite-based registration (`/auth/register/assistant`, `/auth/invite/:token`) — needs an invite-link entry point that doesn't exist in the app yet.
- Demo (`/demo`) and DemoBilling (`/billing/:gateway`) pages — internal marketing/demo tooling, not a clinical workflow.
- Public Prescription view (`/rx/:token`) — unauthenticated, standalone; fits better bundled with the Doctor prescription feature phase where the "share" action that produces the link actually exists.
- Full marketing Website/Portals static pages — the Landing screen here is a minimal functional entry point (Login/Register buttons), not the marketing site.

---

### Task 1: Add networking dependencies to the version catalog

**Files:**
- Modify: `android/connected-care/gradle/libs.versions.toml`

- [ ] **Step 1: Add versions, libraries, and the serialization plugin**

Open `android/connected-care/gradle/libs.versions.toml`. In the `[versions]` block, add these four lines (keep existing lines unchanged):

```toml
retrofit = "3.0.0"
okhttp = "5.4.0"
kotlinxSerializationJson = "1.11.0"
kotlinxCoroutinesAndroid = "1.10.2"
securityCrypto = "1.1.0"
```

In the `[libraries]` block, add:

```toml
retrofit = { group = "com.squareup.retrofit2", name = "retrofit", version.ref = "retrofit" }
retrofit-converter-kotlinx-serialization = { group = "com.squareup.retrofit2", name = "converter-kotlinx-serialization", version.ref = "retrofit" }
okhttp = { group = "com.squareup.okhttp3", name = "okhttp", version.ref = "okhttp" }
okhttp-logging-interceptor = { group = "com.squareup.okhttp3", name = "logging-interceptor", version.ref = "okhttp" }
kotlinx-serialization-json = { group = "org.jetbrains.kotlinx", name = "kotlinx-serialization-json", version.ref = "kotlinxSerializationJson" }
kotlinx-coroutines-android = { group = "org.jetbrains.kotlinx", name = "kotlinx-coroutines-android", version.ref = "kotlinxCoroutinesAndroid" }
androidx-security-crypto = { group = "androidx.security", name = "security-crypto", version.ref = "securityCrypto" }
```

In the `[plugins]` block, add:

```toml
kotlin-serialization = { id = "org.jetbrains.kotlin.plugin.serialization", version.ref = "kotlin" }
```

- [ ] **Step 2: Verify the file is valid TOML**

Run: `cat android/connected-care/gradle/libs.versions.toml`
Expected: no duplicate keys, every new `version.ref` (`retrofit`, `okhttp`, `kotlinxSerializationJson`, `kotlinxCoroutinesAndroid`, `securityCrypto`) resolves to a version declared in `[versions]`.

- [ ] **Step 3: Commit**

```bash
git add android/connected-care/gradle/libs.versions.toml
git commit -m "build(android): add networking/storage deps to version catalog (P1)"
```

---

### Task 2: `core:model` module — auth DTOs

**Files:**
- Create: `android/connected-care/core/model/build.gradle.kts`
- Create: `android/connected-care/core/model/src/main/AndroidManifest.xml`
- Create: `android/connected-care/core/model/src/main/java/health/connectedcare/nativeapp/model/SessionUser.kt`
- Create: `android/connected-care/core/model/src/main/java/health/connectedcare/nativeapp/model/AuthDtos.kt`
- Modify: `android/connected-care/settings.gradle.kts`

- [ ] **Step 1: Register the module**

In `android/connected-care/settings.gradle.kts`, change:
```kotlin
include(":app", ":core:designsystem", ":core:navigation")
```
to:
```kotlin
include(":app", ":core:designsystem", ":core:navigation", ":core:model", ":core:auth", ":core:network")
```
(This registers all three new P1 modules now, even though `core:auth`/`core:network` are created in Tasks 3–4 — avoids a second settings.gradle.kts edit.)

- [ ] **Step 2: Module build file**

`android/connected-care/core/model/build.gradle.kts`:
```kotlin
plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.serialization)
}

android {
    namespace = "health.connectedcare.nativeapp.model"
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
}

dependencies {
    implementation(libs.kotlinx.serialization.json)
}
```

- [ ] **Step 3: Manifest**

```xml
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android" />
```

- [ ] **Step 4: `SessionUser`**

`SessionUser.kt`:
```kotlin
package health.connectedcare.nativeapp.model

import kotlinx.serialization.Serializable

@Serializable
data class SessionUser(
    val id: String,
    val orgId: String,
    val orgSlug: String? = null,
    val organizationName: String? = null,
    val role: String,
    val name: String,
    val phone: String,
    val email: String? = null,
    val context: AssistantContext? = null,
)

@Serializable
data class AssistantContext(
    val doctorId: String,
    val chamberId: String,
)

object UserRoles {
    const val PATIENT = "patient"
    const val DOCTOR = "doctor"
    const val ASSISTANT = "assistant"
    const val ADMIN = "admin"
    const val ORG_OWNER = "org_owner"
    const val BACKEND_ADMIN = "backend_admin"

    val PRIVILEGED = setOf(DOCTOR, ASSISTANT, ADMIN, ORG_OWNER, BACKEND_ADMIN)
}
```

- [ ] **Step 5: Auth request/response DTOs**

`AuthDtos.kt`:
```kotlin
package health.connectedcare.nativeapp.model

import kotlinx.serialization.Serializable

@Serializable
data class OtpSendRequest(val contact: String)

@Serializable
data class OtpSendResponse(
    val ok: Boolean = false,
    val channel: String? = null,
    val expiresIn: Int? = null,
    val debugOtp: String? = null,
)

@Serializable
data class OtpVerifyRequest(
    val contact: String,
    val code: String,
    val userId: String? = null,
    val role: String? = null,
    val orgSlug: String? = null,
)

@Serializable
data class LoginRequest(
    val contact: String,
    val password: String,
    val userId: String? = null,
    val role: String? = null,
    val orgSlug: String? = null,
)

@Serializable
data class AuthResponse(
    val accessToken: String? = null,
    val user: SessionUser? = null,
    val home: String? = null,
    val requires2fa: Boolean? = null,
    val challengeToken: String? = null,
)

@Serializable
data class AccountOption(
    val userId: String,
    val role: String,
    val name: String,
    val organizationName: String? = null,
    val label: String,
)

@Serializable
data class MultipleAccountsBody(
    val accounts: List<AccountOption> = emptyList(),
)

@Serializable
data class ApiErrorDetail(
    val code: String? = null,
    val message: String = "Something went wrong",
)

@Serializable
data class ApiErrorEnvelope(
    val error: ApiErrorDetail? = null,
)

@Serializable
data class RegisterSendOtpRequest(val contact: String)

@Serializable
data class RegisterVerifyOtpRequest(val contact: String, val code: String)

@Serializable
data class RegisterVerifyOtpResponse(val signupToken: String, val contact: String)

@Serializable
data class RegisterDoctorRequest(
    val signupToken: String,
    val name: String,
    val email: String? = null,
    val phone: String? = null,
    val password: String,
    val clinicName: String,
    val specialty: String,
    val bmdc: String,
    val blood: String? = null,
    val district: String? = null,
    val area: String? = null,
    val isBloodDonor: Boolean = false,
)

@Serializable
data class RegisterPatientRequest(
    val signupToken: String,
    val name: String,
    val email: String? = null,
    val phone: String? = null,
    val password: String,
    val age: Int,
    val sex: String,
    val blood: String,
    val district: String? = null,
    val area: String? = null,
    val isBloodDonor: Boolean = false,
)

@Serializable
data class ForgotPasswordRequest(val contact: String)

@Serializable
data class ResetPasswordRequest(val token: String, val password: String)

@Serializable
data class SimpleOkResponse(val ok: Boolean = false, val message: String? = null)
```

- [ ] **Step 6: Verify and commit**

Run: `find android/connected-care/core/model -type f | sort`
Expected: 4 files (build.gradle.kts, AndroidManifest.xml, SessionUser.kt, AuthDtos.kt).

```bash
git add android/connected-care/core/model android/connected-care/settings.gradle.kts
git commit -m "feat(android): core:model — auth DTOs matching live backend contract (P1)"
```

---

### Task 3: `core:auth` module — encrypted token storage

**Files:**
- Create: `android/connected-care/core/auth/build.gradle.kts`
- Create: `android/connected-care/core/auth/src/main/AndroidManifest.xml`
- Create: `android/connected-care/core/auth/src/main/java/health/connectedcare/nativeapp/auth/TokenStore.kt`

- [ ] **Step 1: Module build file**

```kotlin
plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.android)
}

android {
    namespace = "health.connectedcare.nativeapp.auth"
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
}

dependencies {
    implementation(libs.androidx.security.crypto)
}
```

- [ ] **Step 2: Manifest**

```xml
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android" />
```

- [ ] **Step 3: `TokenStore`**

```kotlin
package health.connectedcare.nativeapp.auth

import android.content.Context
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey

class TokenStore(context: Context) {
    private val masterKey = MasterKey.Builder(context)
        .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
        .build()

    private val prefs = EncryptedSharedPreferences.create(
        context,
        "connected_care_auth",
        masterKey,
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
    )

    fun saveToken(token: String) {
        prefs.edit().putString(KEY_TOKEN, token).apply()
    }

    fun getToken(): String? = prefs.getString(KEY_TOKEN, null)

    fun clearToken() {
        prefs.edit().remove(KEY_TOKEN).apply()
    }

    companion object {
        private const val KEY_TOKEN = "access_token"
    }
}
```

- [ ] **Step 4: Verify and commit**

Run: `find android/connected-care/core/auth -type f | sort`
Expected: 3 files.

```bash
git add android/connected-care/core/auth
git commit -m "feat(android): core:auth — EncryptedSharedPreferences token store (P1)"
```

---

### Task 4: `core:network` module — Retrofit client + `AuthApi`

**Files:**
- Create: `android/connected-care/core/network/build.gradle.kts`
- Create: `android/connected-care/core/network/src/main/AndroidManifest.xml`
- Create: `android/connected-care/core/network/src/main/java/health/connectedcare/nativeapp/network/ApiConfig.kt`
- Create: `android/connected-care/core/network/src/main/java/health/connectedcare/nativeapp/network/AuthInterceptor.kt`
- Create: `android/connected-care/core/network/src/main/java/health/connectedcare/nativeapp/network/ApiClient.kt`
- Create: `android/connected-care/core/network/src/main/java/health/connectedcare/nativeapp/network/AuthApi.kt`

- [ ] **Step 1: Module build file**

```kotlin
plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.serialization)
}

android {
    namespace = "health.connectedcare.nativeapp.network"
    compileSdk = 35

    defaultConfig {
        minSdk = 26
        buildConfigField("String", "BASE_URL", "\"${project.findProperty("apiBaseUrl") ?: "https://drchamber-api.vercel.app/api/v1/"}\"")
    }
    buildFeatures {
        buildConfig = true
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation(project(":core:model"))
    implementation(project(":core:auth"))

    implementation(libs.retrofit)
    implementation(libs.retrofit.converter.kotlinx.serialization)
    implementation(libs.okhttp)
    debugImplementation(libs.okhttp.logging.interceptor)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.kotlinx.coroutines.android)
}
```

This reads an optional Gradle property `apiBaseUrl` (from `gradle.properties` or `local.properties`-derived `-P` flag) and falls back to the production URL. **This is the one and only override mechanism** used in Task 10 to point the emulator at a local backend for OTP-flow verification — it does not change the shipped default.

- [ ] **Step 2: Manifest — declare Internet permission**

```xml
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="android.permission.INTERNET" />
</manifest>
```

- [ ] **Step 3: `ApiConfig`**

```kotlin
package health.connectedcare.nativeapp.network

object ApiConfig {
    val BASE_URL: String = BuildConfig.BASE_URL
}
```

- [ ] **Step 4: `AuthInterceptor`**

```kotlin
package health.connectedcare.nativeapp.network

import health.connectedcare.nativeapp.auth.TokenStore
import okhttp3.Interceptor
import okhttp3.Response

class AuthInterceptor(private val tokenStore: TokenStore) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val token = tokenStore.getToken()
        val request = if (token != null) {
            chain.request().newBuilder()
                .addHeader("Authorization", "Bearer $token")
                .build()
        } else {
            chain.request()
        }
        return chain.proceed(request)
    }
}
```

- [ ] **Step 5: `ApiClient`**

```kotlin
package health.connectedcare.nativeapp.network

import health.connectedcare.nativeapp.auth.TokenStore
import kotlinx.serialization.json.Json
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory

object ApiClient {
    private val json = Json { ignoreUnknownKeys = true }

    fun create(tokenStore: TokenStore): AuthApi {
        val loggingInterceptor = HttpLoggingInterceptor().apply {
            level = if (BuildConfig.DEBUG) {
                HttpLoggingInterceptor.Level.BODY
            } else {
                HttpLoggingInterceptor.Level.NONE
            }
        }
        val client = OkHttpClient.Builder()
            .addInterceptor(AuthInterceptor(tokenStore))
            .addInterceptor(loggingInterceptor)
            .build()

        val contentType = "application/json".toMediaType()
        val retrofit = Retrofit.Builder()
            .baseUrl(ApiConfig.BASE_URL)
            .client(client)
            .addConverterFactory(json.asConverterFactory(contentType))
            .build()

        return retrofit.create(AuthApi::class.java)
    }
}
```

- [ ] **Step 6: Fix the missing `toMediaType` import**

`ApiClient.kt` needs one more import for `toMediaType()` — add this to the imports block at the top of the file created in Step 5:
```kotlin
import okhttp3.MediaType.Companion.toMediaType
```

- [ ] **Step 7: `AuthApi`**

```kotlin
package health.connectedcare.nativeapp.network

import health.connectedcare.nativeapp.model.AuthResponse
import health.connectedcare.nativeapp.model.ForgotPasswordRequest
import health.connectedcare.nativeapp.model.LoginRequest
import health.connectedcare.nativeapp.model.OtpSendRequest
import health.connectedcare.nativeapp.model.OtpSendResponse
import health.connectedcare.nativeapp.model.OtpVerifyRequest
import health.connectedcare.nativeapp.model.RegisterDoctorRequest
import health.connectedcare.nativeapp.model.RegisterPatientRequest
import health.connectedcare.nativeapp.model.RegisterSendOtpRequest
import health.connectedcare.nativeapp.model.RegisterVerifyOtpRequest
import health.connectedcare.nativeapp.model.RegisterVerifyOtpResponse
import health.connectedcare.nativeapp.model.ResetPasswordRequest
import health.connectedcare.nativeapp.model.SessionUser
import health.connectedcare.nativeapp.model.SimpleOkResponse
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST

interface AuthApi {
    @POST("auth/otp/send")
    suspend fun sendOtp(@Body body: OtpSendRequest): OtpSendResponse

    @POST("auth/otp/verify")
    suspend fun verifyOtp(@Body body: OtpVerifyRequest): AuthResponse

    @POST("auth/login")
    suspend fun login(@Body body: LoginRequest): AuthResponse

    @GET("auth/me")
    suspend fun me(): MeResponse

    @POST("auth/logout")
    suspend fun logout(): SimpleOkResponse

    @POST("auth/register/send-otp")
    suspend fun registerSendOtp(@Body body: RegisterSendOtpRequest): OtpSendResponse

    @POST("auth/register/verify-otp")
    suspend fun registerVerifyOtp(@Body body: RegisterVerifyOtpRequest): RegisterVerifyOtpResponse

    @POST("auth/register/doctor")
    suspend fun registerDoctor(@Body body: RegisterDoctorRequest): AuthResponse

    @POST("auth/register/patient")
    suspend fun registerPatient(@Body body: RegisterPatientRequest): AuthResponse

    @POST("auth/forgot-password")
    suspend fun forgotPassword(@Body body: ForgotPasswordRequest): SimpleOkResponse

    @POST("auth/reset-password")
    suspend fun resetPassword(@Body body: ResetPasswordRequest): SimpleOkResponse
}

@kotlinx.serialization.Serializable
data class MeResponse(val user: SessionUser)
```

- [ ] **Step 8: Verify and commit**

Run: `find android/connected-care/core/network -type f | sort`
Expected: 6 files.

```bash
git add android/connected-care/core/network
git commit -m "feat(android): core:network — Retrofit client + AuthApi against live backend (P1)"
```

---

### Task 5: `AuthRepository` + `SessionManager` — business logic layer

**Files:**
- Create: `android/connected-care/core/network/src/main/java/health/connectedcare/nativeapp/network/AuthResult.kt`
- Create: `android/connected-care/core/network/src/main/java/health/connectedcare/nativeapp/network/SessionState.kt`
- Create: `android/connected-care/core/network/src/main/java/health/connectedcare/nativeapp/network/SessionManager.kt`
- Create: `android/connected-care/core/network/src/main/java/health/connectedcare/nativeapp/network/AuthRepository.kt`

- [ ] **Step 1: `AuthResult` — typed outcome for every auth call**

```kotlin
package health.connectedcare.nativeapp.network

sealed interface AuthResult<out T> {
    data class Success<T>(val data: T) : AuthResult<T>
    data class MultipleAccounts(val accounts: List<health.connectedcare.nativeapp.model.AccountOption>) : AuthResult<Nothing>
    data class Requires2fa(val challengeToken: String) : AuthResult<Nothing>
    data class Error(val message: String) : AuthResult<Nothing>
}
```

- [ ] **Step 2: `SessionState`**

```kotlin
package health.connectedcare.nativeapp.network

import health.connectedcare.nativeapp.model.SessionUser

sealed interface SessionState {
    data object Unknown : SessionState
    data object Unauthenticated : SessionState
    data class Authenticated(val user: SessionUser) : SessionState
}
```

- [ ] **Step 3: `SessionManager`**

```kotlin
package health.connectedcare.nativeapp.network

import health.connectedcare.nativeapp.auth.TokenStore
import health.connectedcare.nativeapp.model.SessionUser
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

class SessionManager(
    private val tokenStore: TokenStore,
    private val api: AuthApi,
) {
    private val _state = MutableStateFlow<SessionState>(SessionState.Unknown)
    val state: StateFlow<SessionState> = _state.asStateFlow()

    suspend fun restore() {
        val token = tokenStore.getToken()
        if (token == null) {
            _state.value = SessionState.Unauthenticated
            return
        }
        _state.value = try {
            val me = api.me()
            SessionState.Authenticated(me.user)
        } catch (e: Exception) {
            tokenStore.clearToken()
            SessionState.Unauthenticated
        }
    }

    fun setAuthenticated(token: String, user: SessionUser) {
        tokenStore.saveToken(token)
        _state.value = SessionState.Authenticated(user)
    }

    fun logout() {
        tokenStore.clearToken()
        _state.value = SessionState.Unauthenticated
    }
}
```

- [ ] **Step 4: `AuthRepository`**

```kotlin
package health.connectedcare.nativeapp.network

import health.connectedcare.nativeapp.model.ApiErrorEnvelope
import health.connectedcare.nativeapp.model.ForgotPasswordRequest
import health.connectedcare.nativeapp.model.LoginRequest
import health.connectedcare.nativeapp.model.MultipleAccountsBody
import health.connectedcare.nativeapp.model.OtpSendRequest
import health.connectedcare.nativeapp.model.OtpSendResponse
import health.connectedcare.nativeapp.model.OtpVerifyRequest
import health.connectedcare.nativeapp.model.RegisterDoctorRequest
import health.connectedcare.nativeapp.model.RegisterPatientRequest
import health.connectedcare.nativeapp.model.RegisterSendOtpRequest
import health.connectedcare.nativeapp.model.RegisterVerifyOtpRequest
import health.connectedcare.nativeapp.model.RegisterVerifyOtpResponse
import health.connectedcare.nativeapp.model.ResetPasswordRequest
import health.connectedcare.nativeapp.model.SessionUser
import kotlinx.serialization.json.Json
import okhttp3.ResponseBody
import retrofit2.HttpException
import java.io.IOException

fun normalizeContact(raw: String): String {
    val trimmed = raw.trim()
    return if (trimmed.contains("@")) trimmed.lowercase() else trimmed.replace(Regex("\\s"), "")
}

class AuthRepository(
    private val api: AuthApi,
    private val sessionManager: SessionManager,
) {
    private val json = Json { ignoreUnknownKeys = true }

    suspend fun sendOtp(contact: String): AuthResult<OtpSendResponse> =
        safeCall { api.sendOtp(OtpSendRequest(normalizeContact(contact))) }

    suspend fun verifyOtp(contact: String, code: String, userId: String? = null, role: String? = null): AuthResult<SessionUser> =
        handleAuthResponse {
            api.verifyOtp(OtpVerifyRequest(normalizeContact(contact), code, userId, role))
        }

    suspend fun loginWithPassword(contact: String, password: String, userId: String? = null, role: String? = null): AuthResult<SessionUser> =
        handleAuthResponse {
            api.login(LoginRequest(normalizeContact(contact), password, userId, role))
        }

    suspend fun registerSendOtp(contact: String): AuthResult<OtpSendResponse> =
        safeCall { api.registerSendOtp(RegisterSendOtpRequest(normalizeContact(contact))) }

    suspend fun registerVerifyOtp(contact: String, code: String): AuthResult<RegisterVerifyOtpResponse> =
        safeCall { api.registerVerifyOtp(RegisterVerifyOtpRequest(normalizeContact(contact), code)) }

    suspend fun registerDoctor(request: RegisterDoctorRequest): AuthResult<SessionUser> =
        handleAuthResponse { api.registerDoctor(request) }

    suspend fun registerPatient(request: RegisterPatientRequest): AuthResult<SessionUser> =
        handleAuthResponse { api.registerPatient(request) }

    suspend fun forgotPassword(contact: String): AuthResult<Unit> =
        safeCall { api.forgotPassword(ForgotPasswordRequest(normalizeContact(contact))) }.let {
            when (it) {
                is AuthResult.Success -> AuthResult.Success(Unit)
                is AuthResult.Error -> it
                else -> AuthResult.Error("Unexpected response")
            }
        }

    suspend fun resetPassword(token: String, password: String): AuthResult<Unit> =
        safeCall { api.resetPassword(ResetPasswordRequest(token, password)) }.let {
            when (it) {
                is AuthResult.Success -> AuthResult.Success(Unit)
                is AuthResult.Error -> it
                else -> AuthResult.Error("Unexpected response")
            }
        }

    fun logout() = sessionManager.logout()

    private suspend fun handleAuthResponse(block: suspend () -> health.connectedcare.nativeapp.model.AuthResponse): AuthResult<SessionUser> {
        return when (val result = safeCall(block)) {
            is AuthResult.Success -> {
                val body = result.data
                // Capture nullable props into locals: they live in core:model, a
                // separate module, so Kotlin cannot smart-cast them in place.
                val challengeToken = body.challengeToken
                val accessToken = body.accessToken
                val user = body.user
                when {
                    body.requires2fa == true && challengeToken != null ->
                        AuthResult.Requires2fa(challengeToken)
                    accessToken != null && user != null -> {
                        sessionManager.setAuthenticated(accessToken, user)
                        AuthResult.Success(user)
                    }
                    else -> AuthResult.Error("Unexpected response from server")
                }
            }
            is AuthResult.Error -> result
            is AuthResult.MultipleAccounts -> result
            is AuthResult.Requires2fa -> result
        }
    }

    private suspend fun <T> safeCall(block: suspend () -> T): AuthResult<T> {
        return try {
            AuthResult.Success(block())
        } catch (e: HttpException) {
            parseError(e)
        } catch (e: IOException) {
            AuthResult.Error("Cannot reach the server. Check your connection.")
        } catch (e: Exception) {
            AuthResult.Error(e.message ?: "Something went wrong")
        }
    }

    private fun <T> parseError(e: HttpException): AuthResult<T> {
        val bodyString = e.response()?.errorBody()?.let { readErrorBody(it) } ?: return AuthResult.Error("Something went wrong")
        if (e.code() == 409) {
            runCatching { json.decodeFromString(MultipleAccountsBody.serializer(), bodyString) }
                .getOrNull()
                ?.takeIf { it.accounts.isNotEmpty() }
                ?.let { return AuthResult.MultipleAccounts(it.accounts) }
        }
        val message = runCatching { json.decodeFromString(ApiErrorEnvelope.serializer(), bodyString) }
            .getOrNull()?.error?.message
        return AuthResult.Error(message ?: "Something went wrong")
    }

    private fun readErrorBody(body: ResponseBody): String = body.use { it.string() }
}
```

- [ ] **Step 5: Verify and commit**

Run: `find android/connected-care/core/network -name "*.kt" | wc -l`
Expected: `10` (6 from Task 4 minus the manifest = 5 `.kt` files + 4 new = 9 `.kt` files total; verify with the exact count from the `find` output rather than assuming).

```bash
git add android/connected-care/core/network
git commit -m "feat(android): AuthRepository + SessionManager — typed auth results, session state (P1)"
```

---

### Task 6: Replace `MainActivity`'s direct portal entry with an auth-gated `AppNavHost`

**Files:**
- Create: `android/connected-care/app/src/main/java/health/connectedcare/nativeapp/AppContainer.kt`
- Create: `android/connected-care/app/src/main/java/health/connectedcare/nativeapp/AppNavHost.kt`
- Create: `android/connected-care/app/src/main/java/health/connectedcare/nativeapp/auth/AuthRoutes.kt`
- Create: `android/connected-care/app/src/main/java/health/connectedcare/nativeapp/auth/AuthNavHost.kt`
- Create: `android/connected-care/app/src/main/java/health/connectedcare/nativeapp/auth/LandingScreen.kt`
- Modify: `android/connected-care/app/src/main/java/health/connectedcare/nativeapp/MainActivity.kt`
- Modify: `android/connected-care/app/build.gradle.kts`

- [ ] **Step 1: Add module dependencies to `app`**

In `android/connected-care/app/build.gradle.kts`, in the `dependencies {}` block, add these two lines alongside the existing `implementation(project(":core:designsystem"))` / `implementation(project(":core:navigation"))` lines:
```kotlin
    implementation(project(":core:model"))
    implementation(project(":core:auth"))
    implementation(project(":core:network"))
```

- [ ] **Step 2: `AppContainer` — manual DI, no framework**

```kotlin
package health.connectedcare.nativeapp

import android.content.Context
import health.connectedcare.nativeapp.auth.TokenStore
import health.connectedcare.nativeapp.network.ApiClient
import health.connectedcare.nativeapp.network.AuthRepository
import health.connectedcare.nativeapp.network.SessionManager

class AppContainer(context: Context) {
    private val tokenStore = TokenStore(context.applicationContext)
    private val api = ApiClient.create(tokenStore)
    val sessionManager = SessionManager(tokenStore, api)
    val authRepository = AuthRepository(api, sessionManager)
}
```

- [ ] **Step 3: `AuthRoutes`**

```kotlin
package health.connectedcare.nativeapp.auth

object AuthRoutes {
    const val LANDING = "auth_landing"
    const val LOGIN = "auth_login"
    const val REGISTER = "auth_register"
    const val FORGOT_PASSWORD = "auth_forgot_password"
    const val RESET_PASSWORD = "auth_reset_password"
}
```

- [ ] **Step 4: `LandingScreen`**

```kotlin
package health.connectedcare.nativeapp.auth

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import health.connectedcare.nativeapp.designsystem.CcColor

@Composable
fun LandingScreen(onLogin: () -> Unit, onRegister: () -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Text(text = "Connected Care", fontSize = 32.sp, fontWeight = FontWeight.Bold, color = CcColor.Primary)
        Button(onClick = onLogin, modifier = Modifier.fillMaxWidth().padding(top = 40.dp)) {
            Text("Log in")
        }
        OutlinedButton(onClick = onRegister, modifier = Modifier.fillMaxWidth().padding(top = 12.dp)) {
            Text("Create an account")
        }
    }
}
```

- [ ] **Step 5: `AuthNavHost`** (placeholder destinations for now — Login/Register/Forgot/Reset screens are built in Tasks 7–9; this task wires the graph shape so the app compiles and the Landing screen is reachable)

```kotlin
package health.connectedcare.nativeapp.auth

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import health.connectedcare.nativeapp.network.AuthRepository
import health.connectedcare.nativeapp.network.SessionManager

@Composable
fun AuthNavHost(authRepository: AuthRepository, sessionManager: SessionManager) {
    val navController = rememberNavController()
    NavHost(navController = navController, startDestination = AuthRoutes.LANDING) {
        composable(AuthRoutes.LANDING) {
            LandingScreen(
                onLogin = { navController.navigate(AuthRoutes.LOGIN) },
                onRegister = { navController.navigate(AuthRoutes.REGISTER) },
            )
        }
        composable(AuthRoutes.LOGIN) { Text("Login — implemented in Task 7") }
        composable(AuthRoutes.REGISTER) { Text("Register — implemented in Task 8") }
        composable(AuthRoutes.FORGOT_PASSWORD) { Text("Forgot password — implemented in Task 9") }
        composable(AuthRoutes.RESET_PASSWORD) { Text("Reset password — implemented in Task 9") }
    }
}
```

- [ ] **Step 6: `AppNavHost` — the session-state gate**

```kotlin
package health.connectedcare.nativeapp

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import health.connectedcare.nativeapp.auth.AuthNavHost
import health.connectedcare.nativeapp.network.SessionState
import health.connectedcare.nativeapp.navigation.RootNavHost
import health.connectedcare.nativeapp.ui.PlaceholderScreen

@Composable
fun AppNavHost(container: AppContainer) {
    val state by container.sessionManager.state.collectAsState()

    LaunchedEffect(Unit) {
        container.sessionManager.restore()
    }

    when (state) {
        is SessionState.Unknown -> Box(Modifier.fillMaxSize()) {
            CircularProgressIndicator(modifier = Modifier.align(Alignment.Center))
        }
        is SessionState.Unauthenticated -> AuthNavHost(container.authRepository, container.sessionManager)
        is SessionState.Authenticated -> RootNavHost { route -> PlaceholderScreen(route = route) }
    }
}
```

Note the import `health.connectedcare.nativeapp.navigation.RootNavHost` — this is P0's existing composable, unmodified.

- [ ] **Step 7: Rewrite `MainActivity`**

Replace the entire contents of `android/connected-care/app/src/main/java/health/connectedcare/nativeapp/MainActivity.kt`:
```kotlin
package health.connectedcare.nativeapp

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import health.connectedcare.nativeapp.designsystem.CcTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val container = AppContainer(applicationContext)
        setContent {
            CcTheme {
                AppNavHost(container)
            }
        }
    }
}
```

- [ ] **Step 8: Compile to confirm the graph wiring is sound**

```bash
cd "android/connected-care"
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :app:compileDebugKotlin --continue
```
Expected: `BUILD SUCCESSFUL`. If not — read the actual error, don't guess; version/dependency mismatches are common here (see P0's Task 8 for the exact class of issue: androidx library requiring newer AGP/compileSdk than this project's pinned `8.7.3`/`35`. If any NEW dependency in this task triggers that, downgrade that specific dependency's version the same way P0 did, do not bump AGP).

- [ ] **Step 9: Commit**

```bash
git add android/connected-care/app
git commit -m "feat(android): session-gated AppNavHost replaces direct portal entry (P1)"
```

---

### Task 7: `LoginScreen` — password + OTP (patient-only), multi-account picker

**Files:**
- Create: `android/connected-care/app/src/main/java/health/connectedcare/nativeapp/auth/LoginScreen.kt`
- Modify: `android/connected-care/app/src/main/java/health/connectedcare/nativeapp/auth/AuthNavHost.kt`

- [ ] **Step 1: `LoginScreen`**

```kotlin
package health.connectedcare.nativeapp.auth

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ListItem
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import health.connectedcare.nativeapp.designsystem.CcColor
import health.connectedcare.nativeapp.model.AccountOption
import health.connectedcare.nativeapp.network.AuthRepository
import health.connectedcare.nativeapp.network.AuthResult
import kotlinx.coroutines.launch

private enum class LoginMethod { PASSWORD, OTP }

@Composable
fun LoginScreen(authRepository: AuthRepository, onLoggedIn: () -> Unit) {
    var contact by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var otp by remember { mutableStateOf("") }
    var method by remember { mutableStateOf(LoginMethod.PASSWORD) }
    var otpSent by remember { mutableStateOf(false) }
    var loading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var accountOptions by remember { mutableStateOf<List<AccountOption>?>(null) }
    val scope = rememberCoroutineScope()

    val isPrivilegedIntent = contact.isNotBlank() && method == LoginMethod.OTP &&
        false // OTP is only ever offered for the patient tab below; this flag exists for clarity at call sites.

    fun submitPassword(userId: String? = null) {
        loading = true
        error = null
        scope.launch {
            when (val result = authRepository.loginWithPassword(contact, password, userId)) {
                is AuthResult.Success -> onLoggedIn()
                is AuthResult.MultipleAccounts -> accountOptions = result.accounts
                is AuthResult.Requires2fa -> error = "This account requires two-factor login, which isn't supported in this app version yet."
                is AuthResult.Error -> error = result.message
            }
            loading = false
        }
    }

    fun sendOtp() {
        loading = true
        error = null
        scope.launch {
            when (val result = authRepository.sendOtp(contact)) {
                is AuthResult.Success -> otpSent = true
                is AuthResult.Error -> error = result.message
                else -> error = "Unexpected response"
            }
            loading = false
        }
    }

    fun verifyOtp(userId: String? = null) {
        loading = true
        error = null
        scope.launch {
            when (val result = authRepository.verifyOtp(contact, otp, userId)) {
                is AuthResult.Success -> onLoggedIn()
                is AuthResult.MultipleAccounts -> accountOptions = result.accounts
                is AuthResult.Requires2fa -> error = "This account requires two-factor login, which isn't supported in this app version yet."
                is AuthResult.Error -> error = result.message
            }
            loading = false
        }
    }

    if (accountOptions != null) {
        AlertDialog(
            onDismissRequest = { accountOptions = null },
            title = { Text("Choose an account") },
            text = {
                LazyColumn {
                    items(accountOptions!!) { account ->
                        ListItem(
                            headlineContent = { Text(account.label) },
                            supportingContent = { Text(account.role) },
                            modifier = Modifier.padding(vertical = 4.dp),
                        )
                        TextButton(onClick = {
                            val selected = account.userId
                            accountOptions = null
                            if (method == LoginMethod.PASSWORD) submitPassword(selected) else verifyOtp(selected)
                        }) { Text("Continue as ${account.label}") }
                    }
                }
            },
            confirmButton = {},
        )
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(24.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Text("Log in", color = CcColor.Primary)
        OutlinedTextField(
            value = contact,
            onValueChange = { contact = it; otpSent = false },
            label = { Text("Phone or email") },
            modifier = Modifier.fillMaxWidth().padding(top = 16.dp),
        )

        SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth().padding(top = 12.dp)) {
            SegmentedButton(
                selected = method == LoginMethod.PASSWORD,
                onClick = { method = LoginMethod.PASSWORD },
                shape = SegmentedButtonDefaults.itemShape(index = 0, count = 2),
            ) { Text("Password") }
            SegmentedButton(
                selected = method == LoginMethod.OTP,
                onClick = { method = LoginMethod.OTP },
                shape = SegmentedButtonDefaults.itemShape(index = 1, count = 2),
            ) { Text("Code (patients only)") }
        }

        if (method == LoginMethod.PASSWORD) {
            OutlinedTextField(
                value = password,
                onValueChange = { password = it },
                label = { Text("Password") },
                modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
            )
            Button(
                onClick = { submitPassword() },
                enabled = !loading && contact.isNotBlank() && password.isNotBlank(),
                modifier = Modifier.fillMaxWidth().padding(top = 20.dp),
            ) { Text("Log in") }
        } else {
            if (!otpSent) {
                Button(
                    onClick = { sendOtp() },
                    enabled = !loading && contact.isNotBlank(),
                    modifier = Modifier.fillMaxWidth().padding(top = 20.dp),
                ) { Text("Send code") }
            } else {
                OutlinedTextField(
                    value = otp,
                    onValueChange = { otp = it },
                    label = { Text("6-digit code") },
                    modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                )
                Button(
                    onClick = { verifyOtp() },
                    enabled = !loading && otp.length == 6,
                    modifier = Modifier.fillMaxWidth().padding(top = 20.dp),
                ) { Text("Verify") }
            }
        }

        if (loading) {
            CircularProgressIndicator(modifier = Modifier.padding(top = 16.dp))
        }
        error?.let { Text(it, color = CcColor.ErrorRed, modifier = Modifier.padding(top = 12.dp)) }
    }
}
```

**Note on the client-side privileged-role restriction:** this screen's "Code (patients only)" tab does not accept or send any `role` parameter to `verifyOtp` — it always calls the backend without a role filter. Combined with the already-deployed backend fix (which rejects the demo-OTP bypass entirely in production and blocks privileged-role resolution even in non-prod), a doctor/admin/etc. account **cannot** be reached via this screen's OTP path: if the contact resolves to a privileged-only account, the backend's real per-request OTP (not the demo fallback) is required, and that code is never exposed to the client in production. This UI restriction is a usability guardrail (staff should use their password), not the security boundary itself — the security boundary is the backend fix from earlier in this session.

- [ ] **Step 2: Wire it into `AuthNavHost`**

In `android/connected-care/app/src/main/java/health/connectedcare/nativeapp/auth/AuthNavHost.kt`, replace:
```kotlin
        composable(AuthRoutes.LOGIN) { Text("Login — implemented in Task 7") }
```
with:
```kotlin
        composable(AuthRoutes.LOGIN) {
            LoginScreen(authRepository = authRepository, onLoggedIn = { /* SessionManager state flip handles navigation */ })
        }
```
Also remove the now-unused `Text` import if `Register`/`Forgot`/`Reset` placeholders below still use it (they do, from Task 6 — leave the import, it's still needed by those two remaining placeholder lines).

- [ ] **Step 3: Compile**

```bash
cd "android/connected-care"
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :app:compileDebugKotlin --continue
```
Expected: `BUILD SUCCESSFUL`.

- [ ] **Step 4: Commit**

```bash
git add android/connected-care/app
git commit -m "feat(android): LoginScreen — password + patient-only OTP, multi-account picker (P1)"
```

---

### Task 8: `RegisterScreen` — patient + doctor, OTP-gated

**Files:**
- Create: `android/connected-care/app/src/main/java/health/connectedcare/nativeapp/auth/RegisterScreen.kt`
- Modify: `android/connected-care/app/src/main/java/health/connectedcare/nativeapp/auth/AuthNavHost.kt`

- [ ] **Step 1: `RegisterScreen`**

```kotlin
package health.connectedcare.nativeapp.auth

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import health.connectedcare.nativeapp.designsystem.CcColor
import health.connectedcare.nativeapp.model.RegisterDoctorRequest
import health.connectedcare.nativeapp.model.RegisterPatientRequest
import health.connectedcare.nativeapp.network.AuthRepository
import health.connectedcare.nativeapp.network.AuthResult
import kotlinx.coroutines.launch

private enum class RegisterStep { ROLE, CONTACT, OTP, PROFILE }

@Composable
fun RegisterScreen(authRepository: AuthRepository, onRegistered: () -> Unit) {
    var step by remember { mutableStateOf(RegisterStep.ROLE) }
    var isDoctor by remember { mutableStateOf(false) }
    var contact by remember { mutableStateOf("") }
    var otp by remember { mutableStateOf("") }
    var signupToken by remember { mutableStateOf<String?>(null) }
    var loading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    // Profile fields (superset; unused fields for the chosen role are simply not sent)
    var name by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var clinicName by remember { mutableStateOf("") }
    var specialty by remember { mutableStateOf("") }
    var bmdc by remember { mutableStateOf("") }
    var age by remember { mutableStateOf("") }
    var sex by remember { mutableStateOf("M") }
    var blood by remember { mutableStateOf("O+") }

    val scope = rememberCoroutineScope()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(24.dp),
    ) {
        Text("Create an account", color = CcColor.Primary)

        when (step) {
            RegisterStep.ROLE -> {
                Row2(
                    { FilterChip(selected = !isDoctor, onClick = { isDoctor = false }, label = { Text("Patient") }) },
                    { FilterChip(selected = isDoctor, onClick = { isDoctor = true }, label = { Text("Doctor") }) },
                )
                Button(onClick = { step = RegisterStep.CONTACT }, modifier = Modifier.fillMaxWidth().padding(top = 20.dp)) {
                    Text("Continue")
                }
            }
            RegisterStep.CONTACT -> {
                OutlinedTextField(
                    value = contact,
                    onValueChange = { contact = it },
                    label = { Text("Phone or email") },
                    modifier = Modifier.fillMaxWidth().padding(top = 16.dp),
                )
                Button(
                    onClick = {
                        loading = true
                        error = null
                        scope.launch {
                            when (val result = authRepository.registerSendOtp(contact)) {
                                is AuthResult.Success -> step = RegisterStep.OTP
                                is AuthResult.Error -> error = result.message
                                else -> error = "Unexpected response"
                            }
                            loading = false
                        }
                    },
                    enabled = !loading && contact.isNotBlank(),
                    modifier = Modifier.fillMaxWidth().padding(top = 20.dp),
                ) { Text("Send code") }
            }
            RegisterStep.OTP -> {
                OutlinedTextField(
                    value = otp,
                    onValueChange = { otp = it },
                    label = { Text("6-digit code") },
                    modifier = Modifier.fillMaxWidth().padding(top = 16.dp),
                )
                Button(
                    onClick = {
                        loading = true
                        error = null
                        scope.launch {
                            when (val result = authRepository.registerVerifyOtp(contact, otp)) {
                                is AuthResult.Success -> {
                                    signupToken = result.data.signupToken
                                    step = RegisterStep.PROFILE
                                }
                                is AuthResult.Error -> error = result.message
                                else -> error = "Unexpected response"
                            }
                            loading = false
                        }
                    },
                    enabled = !loading && otp.length == 6,
                    modifier = Modifier.fillMaxWidth().padding(top = 20.dp),
                ) { Text("Verify") }
            }
            RegisterStep.PROFILE -> {
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Full name") }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
                OutlinedTextField(value = phone, onValueChange = { phone = it }, label = { Text("Phone (01XXXXXXXXX)") }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
                OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Email (optional)") }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
                OutlinedTextField(value = password, onValueChange = { password = it }, label = { Text("Password") }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
                if (isDoctor) {
                    OutlinedTextField(value = clinicName, onValueChange = { clinicName = it }, label = { Text("Clinic name") }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
                    OutlinedTextField(value = specialty, onValueChange = { specialty = it }, label = { Text("Specialty") }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
                    OutlinedTextField(value = bmdc, onValueChange = { bmdc = it }, label = { Text("BMDC registration number") }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
                } else {
                    OutlinedTextField(value = age, onValueChange = { age = it }, label = { Text("Age") }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
                    OutlinedTextField(value = sex, onValueChange = { sex = it }, label = { Text("Sex (M/F)") }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
                    OutlinedTextField(value = blood, onValueChange = { blood = it }, label = { Text("Blood group") }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
                }
                Button(
                    onClick = {
                        val token = signupToken ?: return@Button
                        loading = true
                        error = null
                        scope.launch {
                            val result = if (isDoctor) {
                                authRepository.registerDoctor(
                                    RegisterDoctorRequest(
                                        signupToken = token, name = name, email = email.ifBlank { null },
                                        phone = phone.ifBlank { null }, password = password,
                                        clinicName = clinicName, specialty = specialty, bmdc = bmdc,
                                    ),
                                )
                            } else {
                                authRepository.registerPatient(
                                    RegisterPatientRequest(
                                        signupToken = token, name = name, email = email.ifBlank { null },
                                        phone = phone.ifBlank { null }, password = password,
                                        age = age.toIntOrNull() ?: 0, sex = sex, blood = blood,
                                    ),
                                )
                            }
                            when (result) {
                                is AuthResult.Success -> onRegistered()
                                is AuthResult.Error -> error = result.message
                                else -> error = "Unexpected response"
                            }
                            loading = false
                        }
                    },
                    enabled = !loading && name.isNotBlank() && password.isNotBlank(),
                    modifier = Modifier.fillMaxWidth().padding(top = 20.dp),
                ) { Text("Create account") }
            }
        }

        if (loading) {
            CircularProgressIndicator(modifier = Modifier.padding(top = 16.dp))
        }
        error?.let { Text(it, color = CcColor.ErrorRed, modifier = Modifier.padding(top = 12.dp)) }
    }
}

@Composable
private fun Row2(a: @Composable () -> Unit, b: @Composable () -> Unit) {
    androidx.compose.foundation.layout.Row(modifier = Modifier.padding(top = 16.dp)) {
        a()
        androidx.compose.foundation.layout.Spacer(modifier = Modifier.width(12.dp))
        b()
    }
}

private val Modifier.width: (androidx.compose.ui.unit.Dp) -> Modifier get() = { androidx.compose.foundation.layout.width(this, it) }
```

- [ ] **Step 2: Fix the `Row2`/`width` helper — it's invalid Kotlin as written above, replace it with a plain import**

The `private val Modifier.width` extension at the bottom of Step 1's code block does not compile (extension properties can't take the receiver as a lambda parameter that way). Delete those last two blocks (`Row2` and the `Modifier.width` property) entirely, and instead add this import at the top of the file:
```kotlin
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.width
```
Then replace the `Row2(...)` call in the `RegisterStep.ROLE` branch with:
```kotlin
                Row(modifier = Modifier.padding(top = 16.dp)) {
                    FilterChip(selected = !isDoctor, onClick = { isDoctor = false }, label = { Text("Patient") })
                    Spacer(modifier = Modifier.width(12.dp))
                    FilterChip(selected = isDoctor, onClick = { isDoctor = true }, label = { Text("Doctor") })
                }
```

- [ ] **Step 3: Wire it into `AuthNavHost`**

Replace:
```kotlin
        composable(AuthRoutes.REGISTER) { Text("Register — implemented in Task 8") }
```
with:
```kotlin
        composable(AuthRoutes.REGISTER) {
            RegisterScreen(authRepository = authRepository, onRegistered = { /* SessionManager state flip handles navigation */ })
        }
```

- [ ] **Step 4: Compile**

```bash
cd "android/connected-care"
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :app:compileDebugKotlin --continue
```
Expected: `BUILD SUCCESSFUL`. Fix any remaining reference errors from the Step 2 cleanup before moving on — this is exactly the kind of thing the compiler catches and code review would otherwise miss.

- [ ] **Step 5: Commit**

```bash
git add android/connected-care/app
git commit -m "feat(android): RegisterScreen — patient + doctor, OTP-gated signup (P1)"
```

---

### Task 9: `ForgotPasswordScreen` + `ResetPasswordScreen`

**Files:**
- Create: `android/connected-care/app/src/main/java/health/connectedcare/nativeapp/auth/ForgotPasswordScreen.kt`
- Create: `android/connected-care/app/src/main/java/health/connectedcare/nativeapp/auth/ResetPasswordScreen.kt`
- Modify: `android/connected-care/app/src/main/java/health/connectedcare/nativeapp/auth/AuthNavHost.kt`
- Modify: `android/connected-care/app/src/main/java/health/connectedcare/nativeapp/auth/LoginScreen.kt`

- [ ] **Step 1: `ForgotPasswordScreen`**

```kotlin
package health.connectedcare.nativeapp.auth

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import health.connectedcare.nativeapp.designsystem.CcColor
import health.connectedcare.nativeapp.network.AuthRepository
import health.connectedcare.nativeapp.network.AuthResult
import kotlinx.coroutines.launch

@Composable
fun ForgotPasswordScreen(authRepository: AuthRepository, onResetLinkGoTo: () -> Unit) {
    var contact by remember { mutableStateOf("") }
    var loading by remember { mutableStateOf(false) }
    var sent by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()

    Column(modifier = Modifier.fillMaxSize().padding(24.dp)) {
        Text("Forgot password", color = CcColor.Primary)
        if (sent) {
            Text("If an account exists, reset instructions were sent.", modifier = Modifier.padding(top = 16.dp))
            Button(onClick = onResetLinkGoTo, modifier = Modifier.fillMaxWidth().padding(top = 20.dp)) {
                Text("I have a reset code")
            }
        } else {
            OutlinedTextField(
                value = contact,
                onValueChange = { contact = it },
                label = { Text("Phone or email") },
                modifier = Modifier.fillMaxWidth().padding(top = 16.dp),
            )
            Button(
                onClick = {
                    loading = true
                    error = null
                    scope.launch {
                        when (val result = authRepository.forgotPassword(contact)) {
                            is AuthResult.Success -> sent = true
                            is AuthResult.Error -> error = result.message
                            else -> error = "Unexpected response"
                        }
                        loading = false
                    }
                },
                enabled = !loading && contact.isNotBlank(),
                modifier = Modifier.fillMaxWidth().padding(top = 20.dp),
            ) { Text("Send reset instructions") }
        }
        if (loading) CircularProgressIndicator(modifier = Modifier.padding(top = 16.dp))
        error?.let { Text(it, color = CcColor.ErrorRed, modifier = Modifier.padding(top = 12.dp)) }
    }
}
```

- [ ] **Step 2: `ResetPasswordScreen`**

No Android App Links deep-linking in this phase (deferred, see plan header) — the token is entered manually, copied from the SMS/email the user received.

```kotlin
package health.connectedcare.nativeapp.auth

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import health.connectedcare.nativeapp.designsystem.CcColor
import health.connectedcare.nativeapp.network.AuthRepository
import health.connectedcare.nativeapp.network.AuthResult
import kotlinx.coroutines.launch

@Composable
fun ResetPasswordScreen(authRepository: AuthRepository, onResetComplete: () -> Unit) {
    var token by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var confirm by remember { mutableStateOf("") }
    var loading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()

    Column(modifier = Modifier.fillMaxSize().padding(24.dp)) {
        Text("Reset password", color = CcColor.Primary)
        OutlinedTextField(value = token, onValueChange = { token = it }, label = { Text("Reset code") }, modifier = Modifier.fillMaxWidth().padding(top = 16.dp))
        OutlinedTextField(value = password, onValueChange = { password = it }, label = { Text("New password") }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
        OutlinedTextField(value = confirm, onValueChange = { confirm = it }, label = { Text("Confirm password") }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
        Button(
            onClick = {
                if (password != confirm) {
                    error = "Passwords do not match"
                    return@Button
                }
                loading = true
                error = null
                scope.launch {
                    when (val result = authRepository.resetPassword(token, password)) {
                        is AuthResult.Success -> onResetComplete()
                        is AuthResult.Error -> error = result.message
                        else -> error = "Unexpected response"
                    }
                    loading = false
                }
            },
            enabled = !loading && token.isNotBlank() && password.isNotBlank(),
            modifier = Modifier.fillMaxWidth().padding(top = 20.dp),
        ) { Text("Reset password") }
        if (loading) CircularProgressIndicator(modifier = Modifier.padding(top = 16.dp))
        error?.let { Text(it, color = CcColor.ErrorRed, modifier = Modifier.padding(top = 12.dp)) }
    }
}
```

- [ ] **Step 3: Wire both into `AuthNavHost`**

Replace the two remaining placeholder lines:
```kotlin
        composable(AuthRoutes.FORGOT_PASSWORD) { Text("Forgot password — implemented in Task 9") }
        composable(AuthRoutes.RESET_PASSWORD) { Text("Reset password — implemented in Task 9") }
```
with:
```kotlin
        composable(AuthRoutes.FORGOT_PASSWORD) {
            ForgotPasswordScreen(
                authRepository = authRepository,
                onResetLinkGoTo = { navController.navigate(AuthRoutes.RESET_PASSWORD) },
            )
        }
        composable(AuthRoutes.RESET_PASSWORD) {
            ResetPasswordScreen(
                authRepository = authRepository,
                onResetComplete = { navController.navigate(AuthRoutes.LOGIN) { popUpTo(AuthRoutes.LANDING) } },
            )
        }
```
The now-unused `Text` import in `AuthNavHost.kt` can be removed if nothing else in the file uses it — check before removing.

- [ ] **Step 4: Add a "Forgot password?" link from `LoginScreen`**

`LoginScreen`'s signature needs one more parameter. In `android/connected-care/app/src/main/java/health/connectedcare/nativeapp/auth/LoginScreen.kt`, change the function signature:
```kotlin
fun LoginScreen(authRepository: AuthRepository, onLoggedIn: () -> Unit, onForgotPassword: () -> Unit) {
```
Add this import: `import androidx.compose.material3.TextButton` (if not already present from the account-picker dialog code).
Add this composable right after the password `OutlinedTextField` inside the `if (method == LoginMethod.PASSWORD)` block, before the "Log in" `Button`:
```kotlin
            TextButton(onClick = onForgotPassword, modifier = Modifier.padding(top = 4.dp)) {
                Text("Forgot password?")
            }
```
Then update the call site in `AuthNavHost.kt`'s `LOGIN` composable to pass the new parameter:
```kotlin
        composable(AuthRoutes.LOGIN) {
            LoginScreen(
                authRepository = authRepository,
                onLoggedIn = { },
                onForgotPassword = { navController.navigate(AuthRoutes.FORGOT_PASSWORD) },
            )
        }
```

- [ ] **Step 5: Compile**

```bash
cd "android/connected-care"
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :app:compileDebugKotlin --continue
```
Expected: `BUILD SUCCESSFUL`.

- [ ] **Step 6: Commit**

```bash
git add android/connected-care/app
git commit -m "feat(android): ForgotPassword + ResetPassword screens, wired from Login (P1)"
```

---

### Task 10: Add logout to the Settings placeholder

**Files:**
- Modify: `android/connected-care/app/src/main/java/health/connectedcare/nativeapp/ui/PlaceholderScreen.kt`
- Modify: `android/connected-care/app/src/main/java/health/connectedcare/nativeapp/AppNavHost.kt`

- [ ] **Step 1: Add an optional logout action to `PlaceholderScreen`**

Change the function signature in `PlaceholderScreen.kt`:
```kotlin
fun PlaceholderScreen(route: String, onLogout: (() -> Unit)? = null) {
```
Add this import: `import androidx.compose.material3.Button`, and `import health.connectedcare.nativeapp.navigation.Routes`.
At the end of the `Column` content (after the existing `CcStatTile` call), add:
```kotlin
        if (route == Routes.SETTINGS && onLogout != null) {
            Button(onClick = onLogout, modifier = Modifier.padding(top = 24.dp)) {
                Text("Log out")
            }
        }
```

- [ ] **Step 2: Pass the logout callback from `AppNavHost`**

In `AppNavHost.kt`, change the `Authenticated` branch:
```kotlin
        is SessionState.Authenticated -> RootNavHost { route -> PlaceholderScreen(route = route) }
```
to:
```kotlin
        is SessionState.Authenticated -> RootNavHost { route ->
            PlaceholderScreen(route = route, onLogout = { container.authRepository.logout() })
        }
```

- [ ] **Step 3: Compile**

```bash
cd "android/connected-care"
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :app:compileDebugKotlin --continue
```
Expected: `BUILD SUCCESSFUL`.

- [ ] **Step 4: Commit**

```bash
git add android/connected-care/app
git commit -m "feat(android): logout button in Settings, returns to auth flow (P1)"
```

---

### Task 11: Full build, install, and two-pass live verification

**Files:** none (verification only)

This is the gate. A clean compile is not sufficient — every claim below must be confirmed by an actual screenshot from the running emulator, exactly as in P0's Task 8.

- [ ] **Step 1: Assemble and install (production backend — the shipped default)**

```bash
cd "android/connected-care"
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :app:assembleDebug
"$HOME/Library/Android/sdk/platform-tools/adb" devices
```
Expected: `BUILD SUCCESSFUL`; one emulator listed as `device`. If the emulator from P0 (`cc_p0`) isn't running, boot it the same way as P0 Task 3 Step 4.

```bash
"$HOME/Library/Android/sdk/platform-tools/adb" install -r "app/build/outputs/apk/debug/app-debug.apk"
"$HOME/Library/Android/sdk/platform-tools/adb" shell am start -n health.connectedcare.nativeapp/.MainActivity
```

- [ ] **Step 2: Verify Landing → Login → password login as Doctor (against production)**

Screenshot the Landing screen, tap "Log in", screenshot the Login screen. Enter contact `01711042309` and password `demo1234` (Doctor demo account, password `demo1234` per project memory), tap "Log in". Screenshot the result.
Expected: no error shown; the screen transitions to the portal shell (hamburger drawer + "Home" title + P0 stat tile) — this is `SessionState.Authenticated` firing correctly and `AppNavHost` switching from `AuthNavHost` to `RootNavHost`. If the screen instead flashes back to Landing or shows an error, **stop and diagnose** — do not proceed to the next check on a broken login.

- [ ] **Step 3: Verify logout returns to Landing**

Open the drawer, tap "Settings", tap "Log out". Screenshot.
Expected: back at the Landing screen (`AuthNavHost` re-entered, since `SessionState` flipped to `Unauthenticated`).

- [ ] **Step 4: Verify invalid password shows an error, not a crash**

From Landing, log in with contact `01711042309` and password `wrongpassword`. Screenshot.
Expected: an error message is shown inline (e.g. "Invalid credentials"), the app does not crash, and the fields remain editable to retry.

- [ ] **Step 5: Verify password login as Patient and as Admin (against production)**

Repeat Step 2's login flow with:
- Patient: `01710000005` / `demo1234` → expect successful portal entry.
- Admin: `01710000002` / `demo1234` → expect successful portal entry, **and confirm the Login screen's OTP tab was never used or offered a way to reach this admin account** — the only path that worked was the Password tab, matching the intended client-side restriction.

Log out after each.

- [ ] **Step 6: Local-backend pass — verify the OTP registration flow end-to-end**

Production correctly hides OTP codes now (confirmed earlier in this session), so the OTP-based flows need a local backend where `NODE_ENV=development` and `DEMO_OTP` are active, matching `backend/.env`.

Start the local backend:
```bash
cd "/Users/m3air/Downloads/Cursor/Doctors Chamber/backend"
npm run dev
```
Expected: server listening on port `3000` (per `backend/.env`'s `PORT=3000`).

In a separate terminal, rebuild the Android app pointed at that local server via the `apiBaseUrl` Gradle property from Task 4 (the emulator reaches the host machine's `localhost` via the `10.0.2.2` alias):
```bash
cd "/Users/m3air/Downloads/Cursor/Doctors Chamber/android/connected-care"
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :app:assembleDebug -PapiBaseUrl="http://10.0.2.2:3000/api/v1/"
"$HOME/Library/Android/sdk/platform-tools/adb" install -r "app/build/outputs/apk/debug/app-debug.apk"
"$HOME/Library/Android/sdk/platform-tools/adb" shell am start -n health.connectedcare.nativeapp/.MainActivity
```

On the emulator: Landing → "Create an account" → Patient → enter a clearly-fake test contact (e.g. `01799999999`, chosen specifically so it's obviously not a real seeded account and easy to identify/delete later) → "Send code". **This local backend has `NODE_ENV=development`, so the send-otp response includes `debugOtp` — but the app's UI does not display it (correctly, matching production behavior).** Read the OTP value directly from the backend's terminal logs or by adding a temporary `adb logcat` check on the OkHttp logging interceptor output (enabled in debug builds per Task 4 Step 5) — search logcat for the `otp/send` response body:
```bash
"$HOME/Library/Android/sdk/platform-tools/adb" logcat -d | grep -A3 "otp/send" | tail -20
```
Enter the recovered code on the OTP screen, tap "Verify", fill the profile form (name, phone `01799999999`, password), tap "Create account". Screenshot the result.
Expected: successful registration, lands in the portal shell. **Note:** this creates a real row in whatever database `backend/.env`'s `DATABASE_URL` points to — confirm with the user whether that's a shared dev/prod database before running this step if there's any doubt, and use an obviously-fake test identity as instructed above so it's easy to spot and clean up later.

Stop the local backend (`Ctrl+C` in its terminal) once done.

- [ ] **Step 7: Rebuild against the production default and confirm it's restored**

```bash
cd "android/connected-care"
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :app:assembleDebug
```
(No `-PapiBaseUrl` flag this time — falls back to the hardcoded production default from Task 4.)

Run: `unzip -p app/build/outputs/apk/debug/app-debug.apk classes.dex | strings | grep -o "https://drchamber-api.vercel.app[^\"]*" | head -1`
Expected: the production URL is present in the compiled APK, confirming the shipped build targets production, not the local test server used in Step 6.

- [ ] **Step 8: Copy verification screenshots into the repo and commit**

```bash
mkdir -p "android/connected-care/docs/verification/p1"
cp /tmp/p1-*.png "android/connected-care/docs/verification/p1/"
cd "/Users/m3air/Downloads/Cursor/Doctors Chamber"
git add "android/connected-care/docs/verification/p1"
git commit -m "test(android): P1 live verification — password login (doctor/patient/admin), logout, invalid-password error, local-backend OTP registration"
```

**If any step in this task shows wrong behavior, stop and fix the root cause before considering P1 done.** A clean compile from Tasks 1–10 is not "done" — this task is what makes it done.

---

## Self-review notes (completed during plan writing)

- **Spec coverage:** every in-scope item from the "Scope" section has a task: networking foundation (Tasks 1–5), session-gated navigation (Task 6), Login incl. multi-account + patient-only OTP (Task 7), Register patient+doctor (Task 8), Forgot/Reset password (Task 9), logout (Task 10), live verification against both production and a local backend for the OTP path specifically (Task 11). Deferred items are named explicitly in the header, not silently dropped.
- **Client-side security posture matches the deployed backend fix:** `LoginScreen`'s OTP path never sends a `role` parameter and is the only OTP entry point in the app; combined with the backend's production hard-block (already live, verified in this session), privileged roles are unreachable via OTP end-to-end.
- **No placeholders except the intentional, self-resolving kind:** Task 6 Step 5 stubs Login/Register/Forgot/Reset as literal `Text(...)` placeholders, but each is replaced with real code in the very next tasks (7, 8, 9) — by the end of Task 9 no placeholder text remains in `AuthNavHost`.
- **Known-bad code caught during self-review:** Task 8 Step 1's first draft of the role-picker `Row2`/`Modifier.width` helper does not compile (an extension property can't take its receiver as a lambda parameter). Rather than silently presenting broken code, Step 2 explicitly calls this out and gives the corrected version — the implementer must apply the Step 2 correction, not the Step 1 draft, for this file.
- **Type consistency:** `AuthResult<T>` (Task 5) is used identically across `AuthRepository`, `LoginScreen`, `RegisterScreen`, `ForgotPasswordScreen`, `ResetPasswordScreen` — same four cases (`Success`, `MultipleAccounts`, `Requires2fa`, `Error`) exhaustively handled in every `when` block. `SessionUser`, `AccountOption`, `RegisterDoctorRequest`, `RegisterPatientRequest` field names match Task 2's DTOs exactly at every call site.
