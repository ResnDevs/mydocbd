# Native Android P2 — Doctor Portal (clinical core) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give a logged-in doctor a real, usable clinical core on the native app — a role-aware hamburger drawer leading to Dashboard, live Queue (call-next / complete / skip), Patients (search + detail with vitals/history), Prescribe (drug search + issue), and Appointments (approve requests) — every screen wired to the live backend and verified on the emulator with the seeded doctor account.

**Architecture:** A new `core:data` module holds `DoctorApi` (Retrofit) + `DoctorRepository`, reusing P1's `ApiClient`/`AuthInterceptor`/`SessionManager`. The portal shell (`RootNavHost` in `core:navigation`) is refactored to accept a **role-specific drawer item list + a screen-content lambda** instead of its hardcoded Home/Profile/Settings — this closes the P0 reviewer's flagged genericity gap. A new `feature:doctor` module (in the app, or as its own module) holds the doctor screens and a `DoctorNavHost` that plugs into the shell.

**Tech Stack:** Same as P1 — Retrofit 3.0.0 + converter-kotlinx-serialization, OkHttp 4.12.0, kotlinx-serialization-json 1.11.0, coroutines 1.10.2, Compose BOM 2026.06.01, Nav Compose 2.8.9, Kotlin 2.2.21 / AGP 8.7.3 / compileSdk 35. **New library:** `coil-compose` for network images (doctor avatar, chamber logos) — pick the latest compileSdk-35-safe stable at implementation time and downgrade if the AAR-metadata check fails, exactly as P0/P1 did.

---

## Context for the implementer

- P0 + P1 are done, committed, pushed, and runtime-verified. The app has: `app`, `core:designsystem`, `core:navigation`, `core:model`, `core:auth`, `core:network`. A logged-in doctor currently lands on the P1 placeholder portal shell (`RootNavHost` with Home/Profile/Settings placeholders).
- **Live backend:** `https://drchamber-api.vercel.app/api/v1` (production default baked into `core:network`'s `BuildConfig.BASE_URL`). Bearer token is attached automatically by P1's `AuthInterceptor`.
- **Seeded doctor for verification:** phone `01711042309`, password `demo1234` (from project memory). This account has real seeded queue/patient/appointment data on production.
- **Auth scoping (from research):** the server derives the doctor from the JWT `sub` claim — the client never sends a doctor id. Chamber-scoped calls take `?chamberId={id}`; the active chamber is the doctor's first chamber unless switched. For P2, fetch the doctor's chambers once and default to the first; a chamber switcher is deferred to P2B.
- **Error shapes:** two exist — P1 already handles both (`FlatErrorBody` for Fastify's flat `{statusCode,error,message}`, `ApiErrorEnvelope` for the nested `{error:{code,message}}`). Reuse P1's `safeCall`/error-parsing pattern; do not reinvent it.
- **Package base:** `health.connectedcare.nativeapp` (never bare `native`).
- **Exact endpoints for this phase** (verified against the web app + live backend in research; `/api/v1` prefix is already in the base URL, so Retrofit paths are relative, e.g. `dashboard/doctor`):
  - `GET dashboard/doctor` → `{ kpis: [{label,value}], queuePreview: [...], current: {...}|null }`
  - `GET me/doctor/chambers` → `[{ id, name, city, address, schedule, logoUrl? }]`
  - `GET queue/state?chamberId={id}` → `{ paused, waiting: [entry], current: entry|null }`
  - `POST queue/call-next` body `{ chamberId }` → next entry
  - `POST queue/complete` body `{ chamberId }` → `{ ok }`
  - `POST queue/skip` body `{ chamberId }` → `{ ok }`
  - `GET patients?page={1}&limit={50}` → `{ items, total, page, limit, totalPages, hasMore }`
  - `GET patients/search?q={term}&limit={n}` → `{ items: [patient] }`
  - `GET patients/{id}` → patient demographics
  - `GET patients/{id}/vitals/history` → `{ current, history: [reading] }`
  - `GET patients/{id}/history` → event timeline
  - `POST patients/{id}/vitals` body `{ bp?, pulse?, weight?, glucose?, temp?, notes? }` → ok
  - `GET drugs?q={term}&limit={n}` → `[{ id, name, generic, strength, form, ... }]`
  - `POST prescriptions` body `{ patientId, dx?, advice?, clinicalNote?, lines?, chamberId? }` → issued Rx `{ id, shareUrl, ... }`
  - `GET appointments` → `{ items: [appt] }`
  - `GET appointments/requests` → `[request]`
  - `POST appointments/requests/{id}/approve` → created appointment

## Scope: this plan vs deferred (P2B)

**In scope (P2 — daily clinical loop):** role-aware portal shell; Doctor Dashboard (KPIs + queue preview); Queue (state poll + call-next/complete/skip); Patients (paged list + search); Patient detail (demographics + vitals history + record-vitals + event history); Prescribe (drug search + add lines + issue); Appointments (today list + requests approve).

**Deferred to P2B (built + verified in a later plan, named here so nothing is silently dropped):** Drug Search standalone screen + favorites, Chambers management (add/logo/availability/delete), Profile (edit + avatar/signature upload), Settings (workflow/notifications), Billing (plans/pay/history), Assistants (invite/revoke), Analytics charts, AI Chat, Teleconsult (Jitsi), Messages inbox, Follow-ups, FAQ. Multipart uploads and the chamber switcher live here too.

---

### Task 1: Make the portal shell role-aware (`core:navigation`)

Refactor `RootNavHost` so the drawer items and destinations are passed in, not hardcoded. This is a surgical change to an existing file plus one new data type; it must not break the P1 placeholder usage until Task 8 swaps it.

**Files:**
- Modify: `android/connected-care/core/navigation/src/main/java/health/connectedcare/nativeapp/navigation/RootNavHost.kt`
- Create: `android/connected-care/core/navigation/src/main/java/health/connectedcare/nativeapp/navigation/PortalDestination.kt`

- [ ] **Step 1: Add a `PortalDestination` type**

`PortalDestination.kt`:
```kotlin
package health.connectedcare.nativeapp.navigation

import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.vector.ImageVector

data class PortalDestination(
    val route: String,
    val label: String,
    val icon: ImageVector,
    val content: @Composable () -> Unit,
)
```

- [ ] **Step 2: Rewrite `RootNavHost` to take a destination list**

Replace the body of `RootNavHost.kt` (keep the package + the imports it already has, add none beyond what's used) so its signature becomes:
```kotlin
@Composable
fun RootNavHost(
    destinations: List<PortalDestination>,
    headerTitle: String = "Connected Care",
    onLogout: (() -> Unit)? = null,
) {
    val navController = rememberNavController()
    val drawerState = rememberDrawerState(DrawerValue.Closed)
    val scope = rememberCoroutineScope()
    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route
    val startRoute = destinations.first().route

    ModalNavigationDrawer(
        drawerState = drawerState,
        drawerContent = {
            PortalDrawer(
                items = destinations.map { DrawerItem(it.route, it.label, it.icon) },
                currentRoute = currentRoute,
                headerTitle = headerTitle,
                onLogout = onLogout,
                onItemClick = { item ->
                    scope.launch { drawerState.close() }
                    navController.navigate(item.route) {
                        popUpTo(navController.graph.findStartDestination().id) { saveState = true }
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
                    title = destinations.find { it.route == currentRoute }?.label ?: headerTitle,
                    onMenuClick = { scope.launch { drawerState.open() } },
                )
            },
        ) { padding ->
            NavHost(
                navController = navController,
                startDestination = startRoute,
                modifier = Modifier.padding(padding),
            ) {
                destinations.forEach { dest ->
                    composable(dest.route) { dest.content() }
                }
            }
        }
    }
}
```
Remove the old hardcoded `drawerItems` list and the old `screenContent`-based signature. (The imports `androidx.navigation.NavGraph.Companion.findStartDestination`, `rememberNavController`, `currentBackStackEntryAsState`, `composable`, `NavHost`, `ModalNavigationDrawer`, `rememberDrawerState`, `DrawerValue`, `Scaffold`, `rememberCoroutineScope`, `getValue`, `Modifier`, `padding`, `launch` are all already there from P0; drop the now-unused `Icons.*` / `Routes` imports.)

- [ ] **Step 3: Extend `PortalDrawer` to take a header title + optional logout**

In `PortalDrawer.kt`, change the signature to:
```kotlin
@Composable
fun PortalDrawer(
    items: List<DrawerItem>,
    currentRoute: String?,
    onItemClick: (DrawerItem) -> Unit,
    headerTitle: String = "Connected Care",
    onLogout: (() -> Unit)? = null,
) {
```
Replace the hardcoded `"Connected Care"` `Text` with `headerTitle`. After the `Column` of items, add (inside the `ModalDrawerSheet`):
```kotlin
        if (onLogout != null) {
            NavigationDrawerItem(
                label = { Text("Log out") },
                icon = { Icon(Icons.AutoMirrored.Filled.Logout, contentDescription = null) },
                selected = false,
                onClick = onLogout,
                modifier = Modifier.padding(horizontal = 12.dp),
            )
        }
```
Add imports: `androidx.compose.material.icons.Icons`, `androidx.compose.material.icons.automirrored.filled.Logout`.

- [ ] **Step 4: Compile the module**

```bash
cd "android/connected-care"
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :core:navigation:compileDebugKotlin --continue
```
Expected: `BUILD SUCCESSFUL`. This will break `:app` (which still calls the old `RootNavHost(screenContent)` signature) — that's expected and fixed in Task 8. Do NOT compile `:app` yet.

- [ ] **Step 5: Commit**

```bash
git add android/connected-care/core/navigation
git commit -m "refactor(android): RootNavHost takes role-specific destinations + drawer logout (P2)"
```

---

### Task 2: `core:data` module scaffold + Doctor DTOs

**Files:**
- Create: `android/connected-care/core/data/build.gradle.kts`
- Create: `android/connected-care/core/data/src/main/AndroidManifest.xml`
- Create: `android/connected-care/core/data/src/main/java/health/connectedcare/nativeapp/data/doctor/DoctorDtos.kt`
- Modify: `android/connected-care/settings.gradle.kts`

- [ ] **Step 1: Register `:core:data` in settings**

In `settings.gradle.kts`, add `":core:data"` to the `include(...)` list.

- [ ] **Step 2: Module build file**

`core/data/build.gradle.kts`:
```kotlin
plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.serialization)
}

android {
    namespace = "health.connectedcare.nativeapp.data"
    compileSdk = 35
    defaultConfig { minSdk = 26 }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation(project(":core:model"))
    implementation(project(":core:auth"))
    implementation(project(":core:network"))
    implementation(libs.retrofit)
    implementation(libs.retrofit.converter.kotlinx.serialization)
    implementation(libs.okhttp)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.kotlinx.coroutines.android)
}
```

- [ ] **Step 3: Manifest**
```xml
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android" />
```

- [ ] **Step 4: Doctor DTOs**

`DoctorDtos.kt` — mirror the exact response shapes from research. All fields nullable-with-default where the backend may omit them (defensive; `ignoreUnknownKeys` is on):
```kotlin
package health.connectedcare.nativeapp.data.doctor

import kotlinx.serialization.Serializable

@Serializable
data class Kpi(val label: String = "", val value: String = "")

@Serializable
data class QueueEntry(
    val id: String,
    val token: String? = null,
    val name: String = "",
    val meta: String? = null,
    val status: String? = null,
    val patientId: String? = null,
)

@Serializable
data class DoctorDashboard(
    val kpis: List<Kpi> = emptyList(),
    val queuePreview: List<QueueEntry> = emptyList(),
    val current: QueueEntry? = null,
)

@Serializable
data class Chamber(
    val id: String,
    val name: String = "",
    val city: String? = null,
    val address: String? = null,
    val logoUrl: String? = null,
)

@Serializable
data class QueueState(
    val paused: Boolean = false,
    val waiting: List<QueueEntry> = emptyList(),
    val current: QueueEntry? = null,
)

@Serializable
data class ChamberIdBody(val chamberId: String)

@Serializable
data class OkResponse(val ok: Boolean = false)

@Serializable
data class Patient(
    val id: String,
    val name: String = "",
    val nameBn: String? = null,
    val init: String? = null,
    val age: Int? = null,
    val sex: String? = null,
    val blood: String? = null,
    val phone: String? = null,
    val conditions: List<String> = emptyList(),
    val allergies: List<String> = emptyList(),
)

@Serializable
data class PatientPage(
    val items: List<Patient> = emptyList(),
    val total: Int = 0,
    val page: Int = 1,
    val limit: Int = 50,
    val totalPages: Int = 1,
    val hasMore: Boolean = false,
)

@Serializable
data class PatientSearchResult(val items: List<Patient> = emptyList())

@Serializable
data class VitalReading(
    val at: String? = null,
    val bp: String? = null,
    val pulse: String? = null,
    val weight: String? = null,
    val glucose: String? = null,
    val temp: String? = null,
    val notes: String? = null,
)

@Serializable
data class VitalsHistory(
    val current: VitalReading? = null,
    val history: List<VitalReading> = emptyList(),
)

@Serializable
data class RecordVitalsBody(
    val bp: String? = null,
    val pulse: String? = null,
    val weight: String? = null,
    val glucose: String? = null,
    val temp: String? = null,
    val notes: String? = null,
)

@Serializable
data class HistoryEvent(
    val id: String? = null,
    val at: String? = null,
    val kind: String? = null,
    val title: String? = null,
    val detail: String? = null,
)

@Serializable
data class Drug(
    val id: String,
    val name: String = "",
    val generic: String? = null,
    val strength: String? = null,
    val form: String? = null,
    val manufacturer: String? = null,
)

@Serializable
data class PrescriptionLine(
    val name: String,
    val generic: String? = null,
    val dose: String? = null,
    val duration: String? = null,
)

@Serializable
data class IssuePrescriptionBody(
    val patientId: String,
    val dx: String? = null,
    val advice: List<String> = emptyList(),
    val clinicalNote: String? = null,
    val lines: List<PrescriptionLine> = emptyList(),
    val chamberId: String? = null,
)

@Serializable
data class IssuedPrescription(
    val id: String,
    val shareUrl: String? = null,
    val issuedAt: String? = null,
)

@Serializable
data class Appointment(
    val id: String,
    val patientId: String? = null,
    val name: String = "",
    val time: String? = null,
    val meta: String? = null,
    val initialDiagnosis: String? = null,
    val type: String? = null,
    val status: String? = null,
)

@Serializable
data class AppointmentPage(val items: List<Appointment> = emptyList())

@Serializable
data class AppointmentRequest(
    val id: String,
    val name: String = "",
    val ageMeta: String? = null,
    val source: String? = null,
    val reason: String? = null,
    val initialDiagnosis: String? = null,
    val slot: String? = null,
)
```

- [ ] **Step 5: Verify + commit**
```bash
find android/connected-care/core/data -type f | sort
git add android/connected-care/core/data android/connected-care/settings.gradle.kts
git commit -m "feat(android): core:data module + Doctor DTOs matching live contract (P2)"
```

---

### Task 3: `DoctorApi` + `DoctorRepository`

**Files:**
- Create: `android/connected-care/core/data/src/main/java/health/connectedcare/nativeapp/data/doctor/DoctorApi.kt`
- Create: `android/connected-care/core/data/src/main/java/health/connectedcare/nativeapp/data/doctor/DoctorRepository.kt`
- Create: `android/connected-care/core/network/src/main/java/health/connectedcare/nativeapp/network/ApiResult.kt` (a generic result+safeCall extracted for reuse — see Step 1)

- [ ] **Step 1: Extract a reusable `ApiResult` + `apiCall` in `core:network`**

P1's `AuthResult`/`safeCall` are auth-specific (they include `MultipleAccounts`/`Requires2fa`). Add a general-purpose sibling for portal data calls. `ApiResult.kt`:
```kotlin
package health.connectedcare.nativeapp.network

import health.connectedcare.nativeapp.model.ApiErrorEnvelope
import health.connectedcare.nativeapp.model.FlatErrorBody
import kotlinx.serialization.json.Json
import retrofit2.HttpException
import java.io.IOException

sealed interface ApiResult<out T> {
    data class Success<T>(val data: T) : ApiResult<T>
    data class Error(val message: String) : ApiResult<Nothing>
}

private val errorJson = Json { ignoreUnknownKeys = true }

suspend fun <T> apiCall(block: suspend () -> T): ApiResult<T> = try {
    ApiResult.Success(block())
} catch (e: HttpException) {
    val body = e.response()?.errorBody()?.string()
    val msg = body?.let {
        runCatching { errorJson.decodeFromString(FlatErrorBody.serializer(), it) }.getOrNull()?.message
            ?: runCatching { errorJson.decodeFromString(ApiErrorEnvelope.serializer(), it) }.getOrNull()?.error?.message
    }
    ApiResult.Error(msg ?: "Something went wrong")
} catch (e: IOException) {
    ApiResult.Error("Cannot reach the server. Check your connection.")
} catch (e: Exception) {
    ApiResult.Error(e.message ?: "Something went wrong")
}
```

- [ ] **Step 2: `DoctorApi`**
```kotlin
package health.connectedcare.nativeapp.data.doctor

import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Path
import retrofit2.http.Query

interface DoctorApi {
    @GET("dashboard/doctor")
    suspend fun dashboard(): DoctorDashboard

    @GET("me/doctor/chambers")
    suspend fun chambers(): List<Chamber>

    @GET("queue/state")
    suspend fun queueState(@Query("chamberId") chamberId: String): QueueState

    @POST("queue/call-next")
    suspend fun callNext(@Body body: ChamberIdBody): QueueEntry

    @POST("queue/complete")
    suspend fun complete(@Body body: ChamberIdBody): OkResponse

    @POST("queue/skip")
    suspend fun skip(@Body body: ChamberIdBody): OkResponse

    @GET("patients")
    suspend fun patients(@Query("page") page: Int, @Query("limit") limit: Int): PatientPage

    @GET("patients/search")
    suspend fun searchPatients(@Query("q") q: String, @Query("limit") limit: Int): PatientSearchResult

    @GET("patients/{id}")
    suspend fun patient(@Path("id") id: String): Patient

    @GET("patients/{id}/vitals/history")
    suspend fun vitalsHistory(@Path("id") id: String): VitalsHistory

    @GET("patients/{id}/history")
    suspend fun patientHistory(@Path("id") id: String): List<HistoryEvent>

    @POST("patients/{id}/vitals")
    suspend fun recordVitals(@Path("id") id: String, @Body body: RecordVitalsBody): OkResponse

    @GET("drugs")
    suspend fun drugs(@Query("q") q: String, @Query("limit") limit: Int): List<Drug>

    @POST("prescriptions")
    suspend fun issuePrescription(@Body body: IssuePrescriptionBody): IssuedPrescription

    @GET("appointments")
    suspend fun appointments(): AppointmentPage

    @GET("appointments/requests")
    suspend fun appointmentRequests(): List<AppointmentRequest>

    @POST("appointments/requests/{id}/approve")
    suspend fun approveRequest(@Path("id") id: String): Appointment
}
```

- [ ] **Step 3: `DoctorRepository`** (thin wrapper; every method returns `ApiResult`)
```kotlin
package health.connectedcare.nativeapp.data.doctor

import health.connectedcare.nativeapp.network.ApiResult
import health.connectedcare.nativeapp.network.apiCall

class DoctorRepository(private val api: DoctorApi) {
    suspend fun dashboard(): ApiResult<DoctorDashboard> = apiCall { api.dashboard() }
    suspend fun chambers(): ApiResult<List<Chamber>> = apiCall { api.chambers() }
    suspend fun queueState(chamberId: String): ApiResult<QueueState> = apiCall { api.queueState(chamberId) }
    suspend fun callNext(chamberId: String): ApiResult<QueueEntry> = apiCall { api.callNext(ChamberIdBody(chamberId)) }
    suspend fun complete(chamberId: String): ApiResult<OkResponse> = apiCall { api.complete(ChamberIdBody(chamberId)) }
    suspend fun skip(chamberId: String): ApiResult<OkResponse> = apiCall { api.skip(ChamberIdBody(chamberId)) }
    suspend fun patients(page: Int, limit: Int = 50): ApiResult<PatientPage> = apiCall { api.patients(page, limit) }
    suspend fun searchPatients(q: String, limit: Int = 50): ApiResult<PatientSearchResult> = apiCall { api.searchPatients(q, limit) }
    suspend fun patient(id: String): ApiResult<Patient> = apiCall { api.patient(id) }
    suspend fun vitalsHistory(id: String): ApiResult<VitalsHistory> = apiCall { api.vitalsHistory(id) }
    suspend fun patientHistory(id: String): ApiResult<List<HistoryEvent>> = apiCall { api.patientHistory(id) }
    suspend fun recordVitals(id: String, body: RecordVitalsBody): ApiResult<OkResponse> = apiCall { api.recordVitals(id, body) }
    suspend fun drugs(q: String, limit: Int = 20): ApiResult<List<Drug>> = apiCall { api.drugs(q, limit) }
    suspend fun issuePrescription(body: IssuePrescriptionBody): ApiResult<IssuedPrescription> = apiCall { api.issuePrescription(body) }
    suspend fun appointments(): ApiResult<AppointmentPage> = apiCall { api.appointments() }
    suspend fun appointmentRequests(): ApiResult<List<AppointmentRequest>> = apiCall { api.appointmentRequests() }
    suspend fun approveRequest(id: String): ApiResult<Appointment> = apiCall { api.approveRequest(id) }
}
```

- [ ] **Step 4: Expose a `DoctorApi` factory on the existing `ApiClient`**

In `core:network`'s `ApiClient.kt`, add a generic retrofit builder so other modules can create their own API interfaces sharing the same OkHttp client + auth. Add:
```kotlin
    fun retrofit(tokenStore: TokenStore): Retrofit {
        val logging = HttpLoggingInterceptor().apply {
            level = if (BuildConfig.DEBUG) HttpLoggingInterceptor.Level.BODY else HttpLoggingInterceptor.Level.NONE
        }
        val client = OkHttpClient.Builder()
            .addInterceptor(AuthInterceptor(tokenStore))
            .addInterceptor(logging)
            .build()
        val contentType = "application/json".toMediaType()
        return Retrofit.Builder()
            .baseUrl(ApiConfig.BASE_URL)
            .client(client)
            .addConverterFactory(json.asConverterFactory(contentType))
            .build()
    }
```
and refactor the existing `create(tokenStore): AuthApi` to `= retrofit(tokenStore).create(AuthApi::class.java)` so there's one source of truth for the client config (removes the duplicate builder the P1 review flagged).

- [ ] **Step 5: Compile `core:data` + `core:network`**
```bash
cd "android/connected-care"
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :core:data:compileDebugKotlin :core:network:compileDebugKotlin --continue
```
Expected: `BUILD SUCCESSFUL`.

- [ ] **Step 6: Commit**
```bash
git add android/connected-care/core
git commit -m "feat(android): DoctorApi + DoctorRepository + shared ApiResult/retrofit factory (P2)"
```

---

### Task 4: Doctor screen state holders (ViewModels)

The P1 screens used raw `rememberCoroutineScope` (acceptable for simple forms). The doctor screens have polling, pagination, and shared refresh — use lightweight `ViewModel`s so state survives recomposition/rotation and coroutines are lifecycle-scoped. One file per screen's VM to keep them focused.

**Files (all under `android/connected-care/app/src/main/java/health/connectedcare/nativeapp/doctor/`):**
- Create: `DoctorContainer.kt` (builds `DoctorRepository` from the app's `TokenStore`)
- Create: `DashboardViewModel.kt`, `QueueViewModel.kt`, `PatientsViewModel.kt`, `PatientDetailViewModel.kt`, `PrescribeViewModel.kt`, `AppointmentsViewModel.kt`
- Modify: `android/connected-care/app/build.gradle.kts` (add `:core:data` + coil dependency)

- [ ] **Step 1: Add module deps to `app`**

In `app/build.gradle.kts` dependencies, add:
```kotlin
    implementation(project(":core:data"))
    implementation("io.coil-kt.coil3:coil-compose:3.0.4")
    implementation("io.coil-kt.coil3:coil-network-okhttp:3.0.4")
```
(Use the latest stable coil3 at implementation time; if the AAR-metadata check demands compileSdk 36, pin the highest coil3 that accepts 35 — same downgrade discipline as P0/P1. If coil proves troublesome, network images are non-critical for P2 and may be replaced with `CcAvatar` initials only, deferring real image loading to P2B.)

- [ ] **Step 2: `DoctorContainer`**
```kotlin
package health.connectedcare.nativeapp.doctor

import android.content.Context
import health.connectedcare.nativeapp.auth.TokenStore
import health.connectedcare.nativeapp.data.doctor.DoctorApi
import health.connectedcare.nativeapp.data.doctor.DoctorRepository
import health.connectedcare.nativeapp.network.ApiClient

class DoctorContainer(context: Context) {
    private val tokenStore = TokenStore(context.applicationContext)
    private val api = ApiClient.retrofit(tokenStore).create(DoctorApi::class.java)
    val repository = DoctorRepository(api)
}
```

- [ ] **Step 3: `DashboardViewModel`** (representative; the others follow the identical pattern — a `data class UiState`, a `StateFlow`, a `load()` that sets loading/data/error)
```kotlin
package health.connectedcare.nativeapp.doctor

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import health.connectedcare.nativeapp.data.doctor.DoctorDashboard
import health.connectedcare.nativeapp.data.doctor.DoctorRepository
import health.connectedcare.nativeapp.network.ApiResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

data class DashboardUiState(
    val loading: Boolean = false,
    val data: DoctorDashboard? = null,
    val error: String? = null,
)

class DashboardViewModel(private val repo: DoctorRepository) : ViewModel() {
    private val _state = MutableStateFlow(DashboardUiState())
    val state: StateFlow<DashboardUiState> = _state.asStateFlow()

    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.dashboard()) {
                is ApiResult.Success -> DashboardUiState(loading = false, data = r.data)
                is ApiResult.Error -> DashboardUiState(loading = false, error = r.message)
            }
        }
    }
}
```

- [ ] **Step 4: The remaining five ViewModels**

Write `QueueViewModel` (holds `chamberId`, `queueState`; `load(chamberId)`, `callNext()`, `complete()`, `skip()` each refresh state after the action), `PatientsViewModel` (paged list + `search(q)` with 250ms debounce via `viewModelScope` + `delay`), `PatientDetailViewModel` (loads patient+vitals+history in parallel via `async`, `recordVitals(body)`), `PrescribeViewModel` (drug search debounced, local `lines` list add/remove, `issue(patientId, dx, lines)`), `AppointmentsViewModel` (loads appointments + requests, `approve(id)` refreshes). Each is one file, same `UiState`/`StateFlow`/`ApiResult`-`when` shape as Step 3. Full code for each is written during implementation following the Step 3 template exactly — no raw `rememberCoroutineScope` in doctor screens.

- [ ] **Step 5: Compile + commit**
```bash
cd "android/connected-care"
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :app:compileDebugKotlin --continue || true
git add android/connected-care/app
git commit -m "feat(android): Doctor ViewModels + DoctorContainer (P2)"
```
(Compile may still fail here because screens/DoctorNavHost don't exist yet; the commit captures the VMs. The green compile gate is Task 7.)

---

### Task 5: Doctor screens — Dashboard, Queue, Patients, Patient detail

**Files (under `.../nativeapp/doctor/screens/`):** `DoctorDashboardScreen.kt`, `DoctorQueueScreen.kt`, `DoctorPatientsScreen.kt`, `DoctorPatientDetailScreen.kt`

Each screen: takes its `ViewModel` + navigation lambdas, collects `state`, calls `load()` in a `LaunchedEffect(Unit)`, renders loading/error/content using the P1 design-system components (`CcCard`, `CcStatTile`, `CcStatusPill`, `CcAvatar`). Concrete requirements per screen:

- [ ] **Step 1: `DoctorDashboardScreen`** — a `LazyColumn`: a row of `CcStatTile`s from `data.kpis` (label/value), then a "Now serving" `CcCard` from `data.current` (or "No patient in room"), then a "Queue preview" list of `data.queuePreview` rows (each `CcAvatar(name)` + name + token). A "Open Queue" button invokes the `onOpenQueue` nav lambda. Pull-to-refresh optional (deferred); a manual refresh icon in-content is enough.

- [ ] **Step 2: `DoctorQueueScreen`** — header shows current patient (big `CcCard` + `CcStatusPill` for status), three primary buttons **Call Next** / **Complete** / **Skip** wired to the VM actions (disabled while `loading`), then a "Waiting (N)" `LazyColumn` of `state.waiting`. After each action the VM re-fetches `queueState`. Poll every 5s while the screen is resumed via `LaunchedEffect` + `while(true){ delay(5000); vm.load(chamberId) }` (cancels automatically when the composable leaves). Tapping a waiting patient invokes `onOpenPatient(patientId)`.

- [ ] **Step 3: `DoctorPatientsScreen`** — a search `OutlinedTextField` (debounced in the VM), a paged `LazyColumn` of `CcCard` rows (`CcAvatar` + name + age/sex/blood meta + phone). Reaching the last item triggers `vm.loadNextPage()` if `hasMore`. Row tap → `onOpenPatient(id)`.

- [ ] **Step 4: `DoctorPatientDetailScreen`** — top `CcCard` with `CcAvatar` + demographics + allergy `CcStatusPill`s; a "Vitals" section (latest reading + a "Record vitals" button opening a small dialog with bp/pulse/weight/glucose/temp/notes fields → `vm.recordVitals`); a "History" `LazyColumn` of `HistoryEvent`s. A "Prescribe" button → `onPrescribe(patientId)`.

- [ ] **Step 5: Compile (screens only, against their VMs) + commit**
```bash
git add android/connected-care/app
git commit -m "feat(android): Doctor Dashboard/Queue/Patients/PatientDetail screens (P2)"
```

---

### Task 6: Doctor screens — Prescribe + Appointments

**Files:** `.../doctor/screens/DoctorPrescribeScreen.kt`, `.../doctor/screens/DoctorAppointmentsScreen.kt`

- [ ] **Step 1: `DoctorPrescribeScreen`** — a diagnosis `OutlinedTextField`; a drug search `OutlinedTextField` (debounced → `vm.searchDrugs`) with a results dropdown/list; tapping a `Drug` adds a `PrescriptionLine` (with dose/duration editable inline) to a "Selected medicines" list (removable); an advice free-text field; an **Issue prescription** button → `vm.issue(patientId, dx, lines)` → on `ApiResult.Success` show the returned `shareUrl` in a confirmation `CcCard` + an "Issue another / Done" action invoking `onDone`. Errors show inline. This screen receives `patientId` as a nav argument.

- [ ] **Step 2: `DoctorAppointmentsScreen`** — two sections: "Today" (`state.appointments.items` as `CcCard` rows with `CcStatusPill` status) and "Requests" (`state.requests` rows each with an **Approve** button → `vm.approve(id)`, which on success removes it from the list and refreshes). Empty states for both.

- [ ] **Step 3: Compile + commit**
```bash
git add android/connected-care/app
git commit -m "feat(android): Doctor Prescribe + Appointments screens (P2)"
```

---

### Task 7: `DoctorNavHost` + wire the doctor portal into the shell

**Files:**
- Create: `.../nativeapp/doctor/DoctorPortal.kt`
- Modify: `.../nativeapp/AppNavHost.kt`

- [ ] **Step 1: `DoctorPortal`** — builds the `List<PortalDestination>` for a doctor and hosts an inner `NavController` for drill-in routes (patient detail, prescribe) that aren't drawer items. Because `RootNavHost` owns the top-level drawer destinations, drill-ins are handled by making the relevant destination's `content` itself a small `NavHost`. Concretely, `DoctorPortal(container, onLogout)` returns the destinations list where:
  - `dashboard` → `DoctorDashboardScreen(...)`
  - `queue` → `DoctorQueueScreen(...)`
  - `patients` → an inner `NavHost` with `patients_list` → `DoctorPatientsScreen`, `patient/{id}` → `DoctorPatientDetailScreen`, `prescribe/{id}` → `DoctorPrescribeScreen`
  - `appointments` → `DoctorAppointmentsScreen(...)`
  Each VM is remembered via `viewModel { }` factories fed `container.repository`. Provide the exact icons (`Icons.Filled.Dashboard`, `Icons.Filled.Groups` for queue, `Icons.Filled.People` for patients, `Icons.Filled.CalendarMonth` for appointments).

- [ ] **Step 2: Swap the `Authenticated` branch in `AppNavHost`** to route by role:
```kotlin
        is SessionState.Authenticated -> {
            val user = (state as SessionState.Authenticated).user
            when (user.role) {
                UserRoles.DOCTOR -> {
                    val doctorContainer = remember { DoctorContainer(context) }
                    RootNavHost(
                        destinations = doctorPortalDestinations(doctorContainer),
                        headerTitle = user.name,
                        onLogout = { container.authRepository.logout() },
                    )
                }
                else -> RootNavHost(
                    destinations = fallbackDestinations(),
                    headerTitle = user.name,
                    onLogout = { container.authRepository.logout() },
                )
            }
        }
```
`context` from `LocalContext.current`; `fallbackDestinations()` returns a single "Home" destination showing a "Your portal is coming in a later update — use the web app for now" `CcCard` (so non-doctor roles that log in during P2 get a graceful screen, not a crash — patient/admin/etc portals arrive in later phases). Remove the old `PlaceholderScreen`-based authenticated branch.

- [ ] **Step 3: Full app compile**
```bash
cd "android/connected-care"
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :app:compileDebugKotlin --continue
```
Expected: `BUILD SUCCESSFUL`. Fix any reference/type errors before proceeding.

- [ ] **Step 4: Commit**
```bash
git add android/connected-care/app
git commit -m "feat(android): DoctorPortal wired into role-aware shell (P2)"
```

---

### Task 8: Build, install, live verification gate (the QC pass)

**Files:** none (verification only). Same discipline as P0 Task 8 / P1 Task 11 — every claim backed by an emulator screenshot; a clean compile is not "done".

- [ ] **Step 1: Assemble + install**
```bash
cd "android/connected-care"
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :app:assembleDebug
"$HOME/Library/Android/sdk/platform-tools/adb" install -r app/build/outputs/apk/debug/app-debug.apk
"$HOME/Library/Android/sdk/platform-tools/adb" shell am start -n health.connectedcare.nativeapp/.MainActivity
```
(If the emulator `cc_p0` isn't running, boot it as in P0 Task 3 Step 4.)

- [ ] **Step 2: Log in as the seeded doctor and verify the drawer is doctor-specific**

Log in with `01711042309` / `demo1234`. Screenshot. Open the hamburger drawer. Expected: drawer header shows the doctor's name, and items are **Dashboard / Queue / Patients / Appointments** (not the old Home/Profile/Settings), plus a **Log out** item. Screenshot the open drawer.

- [ ] **Step 3: Dashboard loads real data**

On Dashboard, expected: KPI tiles populated from `GET dashboard/doctor` (real numbers, not zeros/blanks), and a queue preview or "no patient" state. Screenshot. If it shows a spinner forever or an error, capture `adb logcat -d | grep -iE "dashboard|okhttp" | tail -30` and diagnose before continuing.

- [ ] **Step 4: Queue actions hit the backend**

Open Queue. Screenshot the state. Tap **Call Next**; screenshot the result (the "now serving" card should update, or show an empty-queue message if no one is waiting — either is a valid backend response, but it must NOT crash or hang). This proves `POST queue/call-next` round-trips.

- [ ] **Step 5: Patients list + search + detail drill-in**

Open Patients. Expected: a list of real seeded patients from `GET patients`. Type a query; expected: list narrows via `GET patients/search`. Tap a patient; expected: the detail screen loads demographics + vitals + history (real drill-in via the inner NavHost — and the system **back button returns to the list**, not to the phone home screen). Screenshot list, search, detail, and post-back.

- [ ] **Step 6: Prescribe drug search (no issue against prod)**

From a patient, tap **Prescribe**. Type a drug name (e.g. "napa"); expected: real results from `GET drugs`. Add one to the medicines list. Screenshot. **Do NOT tap "Issue prescription"** — that writes a real prescription row to the production database. Verifying the drug-search + line-add path is sufficient for the gate; issuing is confirmed later against a local backend or with explicit user go-ahead.

- [ ] **Step 7: Appointments loads**

Open Appointments. Screenshot the Today + Requests sections (populated or graceful empty states). Do not approve a request against prod (it mutates data) unless there is obviously disposable seeded test data and the user has okayed it.

- [ ] **Step 8: If any step shows a crash, infinite spinner, wrong-back-navigation, or blank-where-data-expected, STOP and fix the root cause before declaring P2 done.**

- [ ] **Step 9: Save screenshots + commit + push**
```bash
mkdir -p android/connected-care/docs/verification/p2
cp /tmp/p2-*.png android/connected-care/docs/verification/p2/
git add android/connected-care/docs/verification/p2
git commit -m "test(android): P2 doctor portal live verification — drawer, dashboard, queue, patients, prescribe search, appointments"
git push origin main
```

---

## Self-review notes (completed during plan writing)

- **Spec coverage:** P2 in-scope list (role-aware shell, Dashboard, Queue, Patients, Patient detail, Prescribe, Appointments) each maps to a task (1, 5, 5, 5, 5, 6, 6) with a live-verification step in Task 8. Deferred screens are enumerated explicitly in the Scope section, not dropped.
- **Reuses P1, doesn't duplicate it:** Task 3 Step 4 consolidates the OkHttp/Retrofit builder into one `ApiClient.retrofit()` (addressing the duplicate-client concern) and reuses the `FlatErrorBody`/`ApiErrorEnvelope` error parsing rather than re-inventing it.
- **Addresses the P0 review flag:** Task 1 makes `RootNavHost` take injected destinations, closing the "hardcoded drawer items" genericity gap before a second portal needs it.
- **Verification is real:** Task 8 mirrors P0/P1 — screenshots per claim, explicit "stop and fix" gate, and explicit guardrails against writing test data (prescriptions, approvals) to the production database.
- **Type consistency:** `ApiResult<T>` (Task 3 Step 1) is the single result type across every `DoctorRepository` method and every doctor `ViewModel`'s `when`. DTO field names (Task 2) match the `DoctorApi` signatures (Task 3) and screen usages (Tasks 5–6). `PortalDestination(route,label,icon,content)` (Task 1) matches how `DoctorPortal` (Task 7) constructs the list and how `RootNavHost` consumes it.
- **Known risk called out:** coil3 network-image loading may hit the same compileSdk-36 AAR-metadata wall as okhttp did; Task 4 Step 1 pre-authorizes the downgrade-or-defer path so it doesn't block the phase.
