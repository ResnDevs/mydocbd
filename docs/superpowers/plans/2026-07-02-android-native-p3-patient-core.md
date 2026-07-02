# Native Android P3 — Patient Portal (core) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development or executing-plans. Steps use `- [ ]`.

**Goal:** A logged-in patient gets a working self-service portal on the native app — a role-aware hamburger drawer leading to Home (profile + today's meds + next appointment), Medicines (list + mark-a-dose-taken), Prescriptions (issued Rx with details), Appointments (upcoming + cancel), and Profile — every screen wired to the live `/me/*` backend and verified on the emulator with the seeded patient account.

**Architecture:** Identical shape to P2 (proven). Add `PatientApi` + `PatientRepository` (+ DTOs) to `core:data`. Add a `patient` package in `:app` with a `PatientContainer`, per-screen `ViewModel`s, screens, and `patientPortalDestinations`. Extend `AppNavHost`'s role routing with a `UserRoles.PATIENT` branch. Reuse the role-aware `RootNavHost`, `ApiResult`/`apiCall`, `ApiClient.retrofit()`, and design-system components from P1/P2 — no new infrastructure.

**Tech Stack:** Same as P2. No new libraries.

---

## Context for the implementer

- P0/P1/P2 are done, committed, pushed, verified. Modules exist: `app`, `core:{designsystem,navigation,model,auth,network,data}`. The doctor portal is the working reference — mirror `nativeapp/doctor/*` when building `nativeapp/patient/*`.
- **Live backend:** `https://drchamber-api.vercel.app/api/v1` (baked into `BuildConfig.BASE_URL`). Bearer token auto-attached by P1's `AuthInterceptor`.
- **Seeded patient for verification:** phone `01710000005`, password `demo1234` (project memory). Has real seeded data on production.
- **Auth scoping:** the patient portal is entirely self-service `/me/*` — the client NEVER sends a patient id; the server resolves it from the JWT. So no id parameters on these calls.
- **LenientStringSerializer** already exists in `core:data` (P2) — the backend is untyped JS and sends some fields as number-or-string. Apply it to any patient display field that might be numeric (vitals bp/glucose/pulse, medicine strength/price, queue token/position).
- **Package base:** `health.connectedcare.nativeapp` (never bare `native`).
- **Exact endpoints for this phase** (from research, `/api/v1` prefix already in base URL so paths are relative):
  - `GET me` → `{ id, name, init, age, sex, blood, phone, conditions[], allergies[], avatarUrl? }`
  - `GET me/medicines` → `[{ id, name, generic?, strength?, form?, timeOfDay('morning'|'noon'|'night'), when, taken }]`
  - `POST me/medicines/{doseId}/taken` (no body) → `{ ok }`
  - `GET me/prescriptions` → `[{ id, dx?, advice[], clinicalNote?, doctorName, issuedAt?, shareToken?, lines:[{ name, generic?, dose, timing, duration }] }]`
  - `GET me/appointments` → `[{ id, slotAt, chamber, status, type?, joinUrl? }]`
  - `POST me/appointments/{id}/cancel` (no body) → `{ ok }`
  - `GET me/queue` → `{ inQueue, token?, status?, chamber?, position?, etaLabel? }`

## Scope: this plan vs deferred (P3B)

**In scope (P3 — patient daily core):** role-aware patient shell; Home (profile header + queue status + next appointment + today's medicines); Medicines (grouped by time-of-day + mark-taken action); Prescriptions (list + expandable detail); Appointments (upcoming list + cancel); Profile (details + allergies/conditions + log out).

**Deferred to P3B (named, not dropped):** booking a new appointment (doctor list + availability calendar + book-slot/request — the calendar is the complex piece), reschedule, History tab's Problems/Reports/CarePlan sub-tabs, report upload (multipart), record vitals, clinic messaging, family members, record-share codes, notification preferences, avatar upload, refill requests, public/share Rx view, AI chat, health tools.

---

### Task 1: Patient DTOs + PatientApi + PatientRepository (`core:data`)

**Files:**
- Create: `core/data/src/main/java/health/connectedcare/nativeapp/data/patient/PatientDtos.kt`
- Create: `core/data/src/main/java/health/connectedcare/nativeapp/data/patient/PatientApi.kt`
- Create: `core/data/src/main/java/health/connectedcare/nativeapp/data/patient/PatientRepository.kt`

- [ ] **Step 1: DTOs** — `PatientDtos.kt`:
```kotlin
package health.connectedcare.nativeapp.data.patient

import health.connectedcare.nativeapp.data.doctor.LenientStringSerializer
import kotlinx.serialization.Serializable

@Serializable
data class PatientProfile(
    val id: String,
    val name: String = "",
    val init: String? = null,
    val age: Int? = null,
    val sex: String? = null,
    val blood: String? = null,
    val phone: String? = null,
    val conditions: List<String> = emptyList(),
    val allergies: List<String> = emptyList(),
    val avatarUrl: String? = null,
)

@Serializable
data class Medicine(
    val id: String,
    val name: String = "",
    val generic: String? = null,
    @Serializable(with = LenientStringSerializer::class) val strength: String? = null,
    val form: String? = null,
    val timeOfDay: String? = null,
    val `when`: String? = null,
    val taken: Boolean = false,
)

@Serializable
data class OkResponse(val ok: Boolean = false)

@Serializable
data class RxLine(
    val name: String = "",
    val generic: String? = null,
    @Serializable(with = LenientStringSerializer::class) val dose: String? = null,
    val timing: String? = null,
    val duration: String? = null,
)

@Serializable
data class PatientPrescription(
    val id: String,
    val dx: String? = null,
    val advice: List<String> = emptyList(),
    val clinicalNote: String? = null,
    val doctorName: String = "",
    val issuedAt: String? = null,
    val shareToken: String? = null,
    val lines: List<RxLine> = emptyList(),
)

@Serializable
data class PatientAppointment(
    val id: String,
    val slotAt: String? = null,
    val chamber: String? = null,
    val status: String? = null,
    val type: String? = null,
    val joinUrl: String? = null,
)

@Serializable
data class QueueStatus(
    val inQueue: Boolean = false,
    @Serializable(with = LenientStringSerializer::class) val token: String? = null,
    val status: String? = null,
    val chamber: String? = null,
    @Serializable(with = LenientStringSerializer::class) val position: String? = null,
    val etaLabel: String? = null,
)
```
Note: `when` is a Kotlin keyword → escape with backticks in the DTO (`` `when` ``).

- [ ] **Step 2: `PatientApi`**:
```kotlin
package health.connectedcare.nativeapp.data.patient

import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Path

interface PatientApi {
    @GET("me") suspend fun profile(): PatientProfile
    @GET("me/medicines") suspend fun medicines(): List<Medicine>
    @POST("me/medicines/{doseId}/taken") suspend fun markTaken(@Path("doseId") doseId: String): OkResponse
    @GET("me/prescriptions") suspend fun prescriptions(): List<PatientPrescription>
    @GET("me/appointments") suspend fun appointments(): List<PatientAppointment>
    @POST("me/appointments/{id}/cancel") suspend fun cancelAppointment(@Path("id") id: String): OkResponse
    @GET("me/queue") suspend fun queue(): QueueStatus
}
```

- [ ] **Step 3: `PatientRepository`** (mirror DoctorRepository — factory + ApiResult wrappers):
```kotlin
package health.connectedcare.nativeapp.data.patient

import health.connectedcare.nativeapp.auth.TokenStore
import health.connectedcare.nativeapp.network.ApiClient
import health.connectedcare.nativeapp.network.ApiResult
import health.connectedcare.nativeapp.network.apiCall

fun createPatientRepository(tokenStore: TokenStore): PatientRepository =
    PatientRepository(ApiClient.retrofit(tokenStore).create(PatientApi::class.java))

class PatientRepository(private val api: PatientApi) {
    suspend fun profile(): ApiResult<PatientProfile> = apiCall { api.profile() }
    suspend fun medicines(): ApiResult<List<Medicine>> = apiCall { api.medicines() }
    suspend fun markTaken(doseId: String): ApiResult<OkResponse> = apiCall { api.markTaken(doseId) }
    suspend fun prescriptions(): ApiResult<List<PatientPrescription>> = apiCall { api.prescriptions() }
    suspend fun appointments(): ApiResult<List<PatientAppointment>> = apiCall { api.appointments() }
    suspend fun cancelAppointment(id: String): ApiResult<OkResponse> = apiCall { api.cancelAppointment(id) }
    suspend fun queue(): ApiResult<QueueStatus> = apiCall { api.queue() }
}
```

- [ ] **Step 4: Compile + commit**
```bash
cd "android/connected-care"
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :core:data:compileDebugKotlin --continue
git add android/connected-care/core/data
git commit -m "feat(android): PatientApi + PatientRepository + DTOs (P3)"
```

---

### Task 2: Patient ViewModels + PatientContainer

**Files (under `app/src/main/java/health/connectedcare/nativeapp/patient/`):**
- Create: `PatientContainer.kt`, `PatientViewModels.kt`

- [ ] **Step 1: `PatientContainer`** (mirror DoctorContainer):
```kotlin
package health.connectedcare.nativeapp.patient

import android.content.Context
import health.connectedcare.nativeapp.auth.TokenStore
import health.connectedcare.nativeapp.data.patient.PatientRepository
import health.connectedcare.nativeapp.data.patient.createPatientRepository

class PatientContainer(context: Context) {
    private val tokenStore = TokenStore(context.applicationContext)
    val repository: PatientRepository = createPatientRepository(tokenStore)
}
```

- [ ] **Step 2: `PatientViewModels.kt`** — five ViewModels, each the same `UiState`/`StateFlow`/`ApiResult`-`when` shape as the doctor VMs:
  - `HomeViewModel`: loads profile + queue + appointments + medicines in parallel (via `viewModelScope` sequential awaits or `async`), exposes `HomeUiState(loading, profile, queue, nextAppointment, todaysMedicines, error)`. "Next appointment" = first appointment whose status isn't cancelled; "today's medicines" = the medicines list.
  - `MedicinesViewModel`: `load()` fetches medicines; `markTaken(id)` posts then refreshes. State groups by `timeOfDay`.
  - `PrescriptionsViewModel`: `load()` → list; UI handles expand locally.
  - `AppointmentsViewModel`: `load()` → list; `cancel(id)` posts then refreshes.
  - `ProfileViewModel`: `load()` → profile.

  Each exactly follows the P2 `DashboardViewModel` template (MutableStateFlow + viewModelScope.launch + `when(ApiResult)`). Full code written during implementation from that template.

- [ ] **Step 3: Compile (may fail until screens exist — that's fine) + commit**
```bash
git add android/connected-care/app
git commit -m "feat(android): Patient ViewModels + PatientContainer (P3)"
```

---

### Task 3: Patient screens

**Files (under `app/.../patient/screens/`):** `PatientHomeScreen.kt`, `PatientMedicinesScreen.kt`, `PatientPrescriptionsScreen.kt`, `PatientAppointmentsScreen.kt`, `PatientProfileScreen.kt`

Reuse `CcCard`, `CcAvatar`, `CcStatTile`, `CcStatusPill`, and the `ScreenState`/`SectionTitle` helper pattern from `DoctorScreens.kt` (copy those two private helpers into a shared spot or re-declare them privately per file). Requirements:

- [ ] **Step 1: `PatientHomeScreen`** — LazyColumn: a profile header `CcCard` (`CcAvatar(name)` + name + age/sex/blood + patient id); if `queue.inQueue`, a "You're in the queue" `CcCard` (token + position + etaLabel + `CcStatusPill`); a "Next appointment" `CcCard` (chamber + slotAt + status pill, or "No upcoming appointments"); a "Today's medicines" section listing meds with a taken/not `CcStatusPill`. Read-only overview.

- [ ] **Step 2: `PatientMedicinesScreen`** — a "N of M doses taken" summary line, then meds grouped under Morning/Noon/Night headers; each row is a `CcCard` with name + generic + `when`, and a button/checkbox "Mark taken" (disabled if already `taken`) → `vm.markTaken(id)`. After marking, the row reflects taken state on refresh.

- [ ] **Step 3: `PatientPrescriptionsScreen`** — LazyColumn of prescription `CcCard`s: doctor name + issuedAt + dx; tapping expands to show `lines` (name · dose · timing · duration) and `advice` bullets. Expansion state is local (`remember`).

- [ ] **Step 4: `PatientAppointmentsScreen`** — "Upcoming" list of appointment `CcCard`s (chamber + slotAt + status pill); each non-cancelled one has a **Cancel** button → `vm.cancel(id)` (refreshes on success). If `joinUrl` present + type video, show a "Video visit" pill (actual join deferred to P3B). Empty state.

- [ ] **Step 5: `PatientProfileScreen`** — a `CcCard` with all demographics; allergy + condition `CcStatusPill`s; (log out is provided by the drawer, so no logout button needed here — but a read-only profile is the screen). 

- [ ] **Step 6: Commit**
```bash
git add android/connected-care/app
git commit -m "feat(android): Patient screens — Home/Medicines/Prescriptions/Appointments/Profile (P3)"
```

---

### Task 4: `patientPortalDestinations` + wire into `AppNavHost`

**Files:**
- Create: `app/.../patient/PatientPortal.kt`
- Modify: `app/.../AppNavHost.kt`

- [ ] **Step 1: `PatientPortal.kt`** — mirror `DoctorPortal.kt`: a `rememberVm` helper (or import the doctor one if made internal — simplest is to re-declare a private copy) and `patientPortalDestinations(container: PatientContainer): List<PortalDestination>` with five destinations:
  - `home` → `PatientHomeScreen` (icon `Icons.Filled.Home`)
  - `medicines` → `PatientMedicinesScreen` (icon `Icons.Filled.Medication`)
  - `prescriptions` → `PatientPrescriptionsScreen` (icon `Icons.Filled.Description`)
  - `appointments` → `PatientAppointmentsScreen` (icon `Icons.Filled.CalendarMonth`)
  - `profile` → `PatientProfileScreen` (icon `Icons.Filled.Person`)
  No drill-in sub-NavHost needed for P3 (prescriptions expand in place).

- [ ] **Step 2: Add the patient branch to `AppNavHost`'s role `when`:**
```kotlin
                UserRoles.PATIENT -> {
                    val patientContainer = remember { PatientContainer(context) }
                    RootNavHost(
                        destinations = patientPortalDestinations(patientContainer),
                        headerTitle = s.user.name,
                        onLogout = onLogout,
                    )
                }
```
(Add imports `health.connectedcare.nativeapp.patient.PatientContainer` and `...patient.patientPortalDestinations`.)

- [ ] **Step 3: Full app compile**
```bash
cd "android/connected-care"
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :app:compileDebugKotlin --continue
```
Expected: `BUILD SUCCESSFUL`. Fix reference/type errors before proceeding.

- [ ] **Step 4: Commit**
```bash
git add android/connected-care/app
git commit -m "feat(android): PatientPortal wired into role-aware shell (P3)"
```

---

### Task 5: Build, install, live verification gate

**Files:** none (verification). Same discipline as P2 Task 8 — screenshots per claim; a clean compile is not "done".

- [ ] **Step 1: Assemble + install**
```bash
cd "android/connected-care"
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :app:assembleDebug
"$HOME/Library/Android/sdk/platform-tools/adb" install -r app/build/outputs/apk/debug/app-debug.apk
```
(Boot `cc_p0` if not running — see P0 Task 3.)

- [ ] **Step 2: Log in as the seeded patient** (`01710000005` / `demo1234`, clear app data first). Expected: lands on the **patient** drawer (header = patient name, items Home/Medicines/Prescriptions/Appointments/Profile + Log out). Screenshot the open drawer.

- [ ] **Step 3: Home loads real data** — profile header populated, next-appointment + today's-medicines sections render (real or graceful empty). Screenshot. If infinite spinner/error, `adb logcat -d | grep -iE "me/|okhttp" | tail -30` and diagnose.

- [ ] **Step 4: Medicines + mark-taken** — open Medicines; if any dose exists, tap "Mark taken"; screenshot before/after (the row should flip to taken on refresh). This proves `POST me/medicines/{id}/taken` round-trips. If no medicines seeded, note the empty state is consistent and skip the POST.

- [ ] **Step 5: Prescriptions expand** — open Prescriptions; tap a card to expand its medicine lines + advice. Screenshot. (If none seeded, screenshot the empty state.)

- [ ] **Step 6: Appointments render** — open Appointments; screenshot. Do NOT tap Cancel against prod unless there's obviously disposable seeded data (it mutates). 

- [ ] **Step 7: Back-nav** — from a non-Home drawer screen press system back; confirm it returns to Home and the app stays open (not phone home). Screenshot + `adb shell dumpsys window | grep mCurrentFocus` (must still be `health.connectedcare.nativeapp`).

- [ ] **Step 8: Stop-and-fix gate** — any crash / infinite spinner / wrong-back / blank-where-data-expected → fix root cause before declaring P3 done.

- [ ] **Step 9: Save screenshots + commit + push**
```bash
mkdir -p android/connected-care/docs/verification/p3
cp /tmp/p3-*.png android/connected-care/docs/verification/p3/
git add android/connected-care/docs/verification/p3
git commit -m "test(android): P3 patient portal live verification"
git push origin main
```

---

## Self-review notes (completed during plan writing)

- **Spec coverage:** in-scope patient tabs (Home, Medicines+mark-taken, Prescriptions, Appointments+cancel, Profile) each map to Task 3 steps + a Task 5 verification step. Deferred items enumerated in Scope, not dropped.
- **Reuses P1/P2, no new infra:** PatientRepository uses the shared `apiCall`/`ApiResult` and `ApiClient.retrofit()`; screens reuse the design system; `AppNavHost` gains one role branch; `RootNavHost` unchanged (already role-generic from P2).
- **Self-service scoping honored:** every `PatientApi` call is a `/me/*` path with no id parameter except the dose/appointment ids that are the action targets — never a patient id.
- **Contract-mismatch defense:** `LenientStringSerializer` (from P2) pre-applied to the fields most likely to be numeric (medicine strength, rx dose, queue token/position) so the P2-class "number where String expected" crash can't recur on those.
- **Type consistency:** `ApiResult<T>` uniform across `PatientRepository` + every VM; DTO field names (Task 1) match `PatientApi` (Task 1) and screen usages (Task 3); `PortalDestination(route,label,icon,content)` matches how `patientPortalDestinations` builds and `RootNavHost` consumes.
- **Kotlin keyword:** `when` is a reserved word used as a medicine field — escaped as `` `when` `` in the DTO; screens must reference it the same way.
