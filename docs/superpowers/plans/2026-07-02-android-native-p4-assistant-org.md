# Native Android P4 — Assistant + Org Portals (core) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development or executing-plans. Steps use `- [ ]`.

**Goal:** Two more roles on the role-aware shell. Assistant: Dashboard (KPIs + schedule), Queue (view the active chamber's queue + edit a waiting patient's initial diagnosis), Patients (search + register a walk-in + check them into the queue). Org owner: Dashboard (org overview), Doctors (list + suspend/activate), Billing (seat billing). Both wired to the live backend and verified on the emulator with the seeded accounts.

**Architecture:** Identical to P2/P3 (proven). Add `AssistantApi`/`OrgApi` (+ repositories + DTOs) to `core:data`. Add `assistant` and `org` packages in `:app` (Container + ViewModels + screens + `*PortalDestinations`). Extend `AppNavHost` with `UserRoles.ASSISTANT` and `UserRoles.ORG_OWNER` branches. Reuse the role-aware `RootNavHost`, `ApiResult`/`apiCall`, `ApiClient.retrofit()`, design-system components, and `LenientStringSerializer`.

**Tech Stack:** Same as P2. No new libraries.

---

## Context for the implementer

- P0–P3 done, committed, pushed, verified. Doctor + patient portals are the working references — mirror them. Modules: `app`, `core:{designsystem,navigation,model,auth,network,data}`.
- **Live backend:** `https://drchamber-api.vercel.app/api/v1`. Bearer token auto-attached.
- **Seeded accounts (both `demo1234`):** Assistant `01816552091` (role `assistant`, name "Md. Rahim Uddin", home `/desk`); Org owner `01710000001` (role `org_owner`, name "Popular Diagnostics — Owner", home `/org`).
- **Assistant scoping — IMPORTANT:** the session user's `context` field is null for assistants; the doctor/chamber context comes from **`GET assistants/context` → `{ assistantId, doctorId, chamberId, permissions }`**. Queue calls need `chamberId` as a query param (`GET queue/state?chamberId={id}`). So the assistant queue flow is: fetch context → get `chamberId` → fetch queue state. If the assistant has no context configured, `assistants/context` may 404/empty — handle gracefully (show "No chamber assigned — set one up in the web app").
- **Org scoping:** all `/org/*` endpoints derive the org from the JWT `orgId`; no ids sent.
- **Role constants:** `UserRoles.ASSISTANT = "assistant"`, `UserRoles.ORG_OWNER = "org_owner"` (already in `core:model`).
- **Reuse existing DTOs where identical:** the doctor package already has `QueueState`/`QueueEntry`/`Patient`/`Kpi`. For P4, either reuse `health.connectedcare.nativeapp.data.doctor.*` types directly from the assistant repository, or declare assistant-specific ones. Reusing the doctor `QueueState`/`QueueEntry`/`Patient`/`Kpi` is fine and avoids duplication — but note the assistant queue entry has an extra `initialDiagnosis` field, so the shared `QueueEntry` must include `initialDiagnosis: String? = null` (add it to the doctor `QueueEntry` — additive, safe).
- **Exact endpoints (research-verified, `/api/v1` prefix already in base URL):**
  - Assistant: `GET dashboard/assistant` → `{ kpis:[{value,label}], schedule:[{time,name,meta,status}] }`; `GET assistants/context` → `{ assistantId, doctorId, chamberId, permissions[] }`; `GET queue/state?chamberId={id}` → `{ paused, waiting:[entry], current }`; `PATCH queue/entries/{id}/diagnosis` body `{ initialDiagnosis }` → ok; `GET patients/search?q=&limit=` → `{ items:[patient] }` (or a bare array — handle both by using the `PatientSearchResult` wrapper which tolerates it); `POST patients` body `{ name, age, sex, blood, phone }` → patient; `POST queue/check-in` body `{ chamberId, patientId, initialDiagnosis? }` → `{ token }`.
  - Org: `GET org/overview` → `{ org:{name,seatLimit,pricePerSeatBdt}, activeDoctors, totalDoctors, totalPatients, monthlyTotalBdt, seatsLeft, subscription:{active,status,renewsAt?,note?} }`; `GET org/doctors` → `[{ id, name, phone, spec, active, external?, chambers:[{id,name,city}] }]`; `PATCH org/doctors/{id}/active` body `{ active }` → `{ ok, active }`; `GET org/billing` → similar to overview.

## Scope: this plan vs deferred (P4B)

**In scope (P4):** Assistant Dashboard/Queue(view+edit-dx)/Patients(search+register+check-in); Org Dashboard/Doctors(list+suspend/activate)/Billing.

**Deferred to P4B (named):** Assistant — Appointments (create request/approve), Billing (invoicing), report Upload (multipart), Settings, Messages, context switcher UI (P4 uses the assistant's existing configured context read-only), patient-detail drill-in. Org — add-doctor form (big multi-field + chamber sub-object), logo upload (multipart).

---

### Task 1: Add `initialDiagnosis` to shared `QueueEntry`, then Assistant + Org DTOs/APIs/Repos (`core:data`)

**Files:**
- Modify: `core/data/.../doctor/DoctorDtos.kt` (add one nullable field to `QueueEntry`)
- Create: `core/data/.../assistant/AssistantDtos.kt`, `AssistantApi.kt`, `AssistantRepository.kt`
- Create: `core/data/.../org/OrgDtos.kt`, `OrgApi.kt`, `OrgRepository.kt`

- [ ] **Step 1:** In `DoctorDtos.kt`, add to `QueueEntry` (additive, keeps doctor code working): `val initialDiagnosis: String? = null`.

- [ ] **Step 2: `AssistantDtos.kt`** — assistant-specific shapes (reuse doctor `QueueState`/`QueueEntry`/`Patient`/`Kpi`/`PatientSearchResult` by import; declare only the new ones):
```kotlin
package health.connectedcare.nativeapp.data.assistant

import kotlinx.serialization.Serializable

@Serializable
data class AssistantContext(
    val assistantId: String? = null,
    val doctorId: String? = null,
    val chamberId: String? = null,
    val permissions: List<String> = emptyList(),
)

@Serializable
data class ScheduleItem(
    val time: String? = null,
    val name: String = "",
    val meta: String? = null,
    val status: String? = null,
)

@Serializable
data class AssistantDashboard(
    val kpis: List<health.connectedcare.nativeapp.data.doctor.Kpi> = emptyList(),
    val schedule: List<ScheduleItem> = emptyList(),
)

@Serializable
data class DiagnosisBody(val initialDiagnosis: String)

@Serializable
data class NewPatientBody(
    val name: String,
    val age: Int,
    val sex: String,
    val blood: String,
    val phone: String,
)

@Serializable
data class CheckInBody(
    val chamberId: String,
    val patientId: String,
    val initialDiagnosis: String? = null,
)

@Serializable
data class CheckInResult(val token: String? = null)

@Serializable
data class OkResponse(val ok: Boolean = false)
```

- [ ] **Step 3: `AssistantApi.kt`**:
```kotlin
package health.connectedcare.nativeapp.data.assistant

import health.connectedcare.nativeapp.data.doctor.Patient
import health.connectedcare.nativeapp.data.doctor.PatientSearchResult
import health.connectedcare.nativeapp.data.doctor.QueueState
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.Path
import retrofit2.http.Query

interface AssistantApi {
    @GET("dashboard/assistant") suspend fun dashboard(): AssistantDashboard
    @GET("assistants/context") suspend fun context(): AssistantContext
    @GET("queue/state") suspend fun queueState(@Query("chamberId") chamberId: String): QueueState
    @PATCH("queue/entries/{id}/diagnosis") suspend fun setDiagnosis(@Path("id") id: String, @Body body: DiagnosisBody): OkResponse
    @GET("patients/search") suspend fun searchPatients(@Query("q") q: String, @Query("limit") limit: Int): PatientSearchResult
    @POST("patients") suspend fun createPatient(@Body body: NewPatientBody): Patient
    @POST("queue/check-in") suspend fun checkIn(@Body body: CheckInBody): CheckInResult
}
```

- [ ] **Step 4: `AssistantRepository.kt`** (factory + `apiCall` wrappers, mirror DoctorRepository):
```kotlin
package health.connectedcare.nativeapp.data.assistant

import health.connectedcare.nativeapp.auth.TokenStore
import health.connectedcare.nativeapp.data.doctor.Patient
import health.connectedcare.nativeapp.data.doctor.PatientSearchResult
import health.connectedcare.nativeapp.data.doctor.QueueState
import health.connectedcare.nativeapp.network.ApiClient
import health.connectedcare.nativeapp.network.ApiResult
import health.connectedcare.nativeapp.network.apiCall

fun createAssistantRepository(tokenStore: TokenStore): AssistantRepository =
    AssistantRepository(ApiClient.retrofit(tokenStore).create(AssistantApi::class.java))

class AssistantRepository(private val api: AssistantApi) {
    suspend fun dashboard(): ApiResult<AssistantDashboard> = apiCall { api.dashboard() }
    suspend fun context(): ApiResult<AssistantContext> = apiCall { api.context() }
    suspend fun queueState(chamberId: String): ApiResult<QueueState> = apiCall { api.queueState(chamberId) }
    suspend fun setDiagnosis(id: String, dx: String): ApiResult<OkResponse> = apiCall { api.setDiagnosis(id, DiagnosisBody(dx)) }
    suspend fun searchPatients(q: String): ApiResult<PatientSearchResult> = apiCall { api.searchPatients(q, 50) }
    suspend fun createPatient(body: NewPatientBody): ApiResult<Patient> = apiCall { api.createPatient(body) }
    suspend fun checkIn(chamberId: String, patientId: String, dx: String?): ApiResult<CheckInResult> = apiCall { api.checkIn(CheckInBody(chamberId, patientId, dx)) }
}
```

- [ ] **Step 5: `OrgDtos.kt`**:
```kotlin
package health.connectedcare.nativeapp.data.org

import health.connectedcare.nativeapp.data.doctor.LenientStringSerializer
import kotlinx.serialization.Serializable

@Serializable
data class OrgInfo(
    val name: String = "",
    val seatLimit: Int? = null,
    val pricePerSeatBdt: Int? = null,
)

@Serializable
data class OrgSubscription(
    val active: Boolean = false,
    val status: String? = null,
    val renewsAt: String? = null,
    val note: String? = null,
)

@Serializable
data class OrgOverview(
    val org: OrgInfo = OrgInfo(),
    val activeDoctors: Int = 0,
    val totalDoctors: Int = 0,
    val totalPatients: Int = 0,
    val monthlyTotalBdt: Int = 0,
    val seatsLeft: Int = 0,
    val pricePerSeatBdt: Int = 0,
    val logoUrl: String? = null,
    val subscription: OrgSubscription = OrgSubscription(),
)

@Serializable
data class OrgChamber(val id: String, val name: String = "", val city: String? = null)

@Serializable
data class OrgDoctor(
    val id: String,
    val name: String = "",
    val phone: String? = null,
    val spec: String? = null,
    val active: Boolean = true,
    val external: Boolean = false,
    val chambers: List<OrgChamber> = emptyList(),
)

@Serializable
data class SetActiveBody(val active: Boolean)

@Serializable
data class SetActiveResult(val ok: Boolean = false, val active: Boolean = false)
```

- [ ] **Step 6: `OrgApi.kt`**:
```kotlin
package health.connectedcare.nativeapp.data.org

import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.PATCH
import retrofit2.http.Path

interface OrgApi {
    @GET("org/overview") suspend fun overview(): OrgOverview
    @GET("org/billing") suspend fun billing(): OrgOverview
    @GET("org/doctors") suspend fun doctors(): List<OrgDoctor>
    @PATCH("org/doctors/{id}/active") suspend fun setActive(@Path("id") id: String, @Body body: SetActiveBody): SetActiveResult
}
```

- [ ] **Step 7: `OrgRepository.kt`**:
```kotlin
package health.connectedcare.nativeapp.data.org

import health.connectedcare.nativeapp.auth.TokenStore
import health.connectedcare.nativeapp.network.ApiClient
import health.connectedcare.nativeapp.network.ApiResult
import health.connectedcare.nativeapp.network.apiCall

fun createOrgRepository(tokenStore: TokenStore): OrgRepository =
    OrgRepository(ApiClient.retrofit(tokenStore).create(OrgApi::class.java))

class OrgRepository(private val api: OrgApi) {
    suspend fun overview(): ApiResult<OrgOverview> = apiCall { api.overview() }
    suspend fun billing(): ApiResult<OrgOverview> = apiCall { api.billing() }
    suspend fun doctors(): ApiResult<List<OrgDoctor>> = apiCall { api.doctors() }
    suspend fun setActive(id: String, active: Boolean): ApiResult<SetActiveResult> = apiCall { api.setActive(id, SetActiveBody(active)) }
}
```

- [ ] **Step 8: Compile `core:data` + commit**
```bash
cd "android/connected-care"
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :core:data:compileDebugKotlin --continue
git add android/connected-care/core/data
git commit -m "feat(android): Assistant + Org APIs/repositories/DTOs (P4)"
```

---

### Task 2: Assistant portal in `:app`

**Files (under `app/.../assistant/`):** `AssistantContainer.kt`, `AssistantViewModels.kt`, `AssistantScreens.kt`, `AssistantPortal.kt`

- [ ] **Step 1: `AssistantContainer`** — mirror DoctorContainer with `createAssistantRepository`.

- [ ] **Step 2: `AssistantViewModels.kt`** — three VMs (same `UiState`/`StateFlow`/`ApiResult`-`when` template):
  - `AssistantDashboardViewModel`: `load()` → dashboard.
  - `AssistantQueueViewModel`: `start()` fetches `context()` first → stores `chamberId` (or an error "No chamber assigned" if null) → `queueState(chamberId)`; `setDiagnosis(entryId, dx)` posts then refreshes; poll every 5s like the doctor queue.
  - `AssistantPatientsViewModel`: holds `query`, `results`, and check-in flow. `search(q)` (debounced) → results; `register(name,age,sex,blood,phone)` → createPatient then, if the assistant has a chamberId, `checkIn(chamberId, newId, null)`; expose the resulting token/message. (Fetch context once for chamberId; if absent, register still works but check-in is disabled with a note.)

- [ ] **Step 3: `AssistantScreens.kt`** — reuse the `ScreenState`/`SectionTitle`/`CcCard`/`CcAvatar`/`CcStatusPill`/`CcStatTile` patterns:
  - `AssistantDashboardScreen`: KPI `CcStatTile` row + a "Today's schedule" list (time + name + status pill).
  - `AssistantQueueScreen`: current patient `CcCard`; "Waiting (N)" list where each row has an "Edit Dx" action opening a small dialog (text field → `vm.setDiagnosis`). No call-next (that's doctor-only). If context error, show the "No chamber assigned" message.
  - `AssistantPatientsScreen`: a search field + results list; a "Register walk-in" button opening a dialog (name/age/sex/blood/phone) → `vm.register(...)`; on success show the queue token (if checked in) in a confirmation.

- [ ] **Step 4: `AssistantPortal.kt`** — `rememberVm` helper + `assistantPortalDestinations(container)` with Dashboard (`Icons.Filled.Dashboard`), Queue (`Icons.Filled.Groups`), Patients (`Icons.Filled.People`).

- [ ] **Step 5: Commit** (compile happens in Task 4).
```bash
git add android/connected-care/app
git commit -m "feat(android): Assistant portal — Dashboard/Queue/Patients (P4)"
```

---

### Task 3: Org portal in `:app`

**Files (under `app/.../org/`):** `OrgContainer.kt`, `OrgViewModels.kt`, `OrgScreens.kt`, `OrgPortal.kt`

- [ ] **Step 1: `OrgContainer`** — mirror with `createOrgRepository`.

- [ ] **Step 2: `OrgViewModels.kt`** — three VMs:
  - `OrgDashboardViewModel`: `load()` → overview.
  - `OrgDoctorsViewModel`: `load()` → doctors; `toggleActive(id, active)` → setActive then refresh.
  - `OrgBillingViewModel`: `load()` → billing.

- [ ] **Step 3: `OrgScreens.kt`**:
  - `OrgDashboardScreen`: KPI `CcStatTile`s (Active doctors, Total patients, Monthly total, Seats left) + a subscription `CcCard` (status + renewsAt) + org name header.
  - `OrgDoctorsScreen`: list of doctor `CcCard`s (name + spec + phone + chambers) each with an active/suspended `CcStatusPill` and a toggle button ("Suspend"/"Activate") → `vm.toggleActive(id, !active)`.
  - `OrgBillingScreen`: seat-billing `CcStatTile`s (active doctors, price/seat, monthly total, seats left) + subscription card.

- [ ] **Step 4: `OrgPortal.kt`** — `orgPortalDestinations(container)` with Dashboard (`Icons.Filled.Dashboard`), Doctors (`Icons.Filled.People`), Billing (`Icons.Filled.Payments`).

- [ ] **Step 5: Commit**
```bash
git add android/connected-care/app
git commit -m "feat(android): Org portal — Dashboard/Doctors/Billing (P4)"
```

---

### Task 4: Wire both into `AppNavHost` + full compile

- [ ] **Step 1:** Add two role branches to `AppNavHost`'s `when(s.user.role)`:
```kotlin
                UserRoles.ASSISTANT -> {
                    val c = remember { AssistantContainer(context) }
                    RootNavHost(destinations = assistantPortalDestinations(c), headerTitle = s.user.name, onLogout = onLogout)
                }
                UserRoles.ORG_OWNER -> {
                    val c = remember { OrgContainer(context) }
                    RootNavHost(destinations = orgPortalDestinations(c), headerTitle = s.user.name, onLogout = onLogout)
                }
```
Add the four imports (`AssistantContainer`, `assistantPortalDestinations`, `OrgContainer`, `orgPortalDestinations`).

- [ ] **Step 2: Full app compile**
```bash
cd "android/connected-care"
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :app:compileDebugKotlin --continue
```
Expected `BUILD SUCCESSFUL`; fix errors before proceeding.

- [ ] **Step 3: Commit**
```bash
git add android/connected-care/app
git commit -m "feat(android): wire Assistant + Org portals into role-aware shell (P4)"
```

---

### Task 5: Build, install, live verification gate

Same discipline — screenshots per claim; clean compile ≠ done.

- [ ] **Step 1: Assemble + install** (boot `cc_p0` if needed).
- [ ] **Step 2: Assistant** — log in `01816552091`/`demo1234` (clear app data first). Confirm assistant drawer (Dashboard/Queue/Patients + Log out, header = name). Screenshot drawer + Dashboard (KPIs load). Open Queue — either the chamber's queue loads or the "no chamber assigned" message shows (both valid). Open Patients — search returns results. Screenshot each. Do NOT create a patient / check-in against prod unless the user okays writing test data.
- [ ] **Step 3: Org** — log out, log in `01710000001`/`demo1234`. Confirm org drawer (Dashboard/Doctors/Billing). Dashboard overview loads (org name + KPIs). Doctors list loads with active/suspended pills. Billing loads. Screenshot each. Do NOT toggle a doctor active/suspended against prod unless the user okays it (it mutates real org state).
- [ ] **Step 4: Back-nav** — from a non-start drawer screen, system back → start screen, app stays open (`dumpsys window | grep mCurrentFocus` still the app). Screenshot.
- [ ] **Step 5: Stop-and-fix gate** — any crash/spinner/wrong-back/blank-where-data-expected → fix before done. Watch for the P2-class number-vs-string JSON: apply `LenientStringSerializer` to any KPI/amount field that errors.
- [ ] **Step 6: Save screenshots + commit + push**
```bash
mkdir -p android/connected-care/docs/verification/p4
cp /tmp/p4-*.png android/connected-care/docs/verification/p4/
git add android/connected-care/docs/verification/p4
git commit -m "test(android): P4 assistant + org portals live verification"
git push origin main
```

---

## Self-review notes (completed during plan writing)

- **Spec coverage:** Assistant Dashboard/Queue/Patients and Org Dashboard/Doctors/Billing each map to Task 2/3 steps + Task 5 verification. Deferred items enumerated in Scope.
- **Reuses everything:** `apiCall`/`ApiResult`, `ApiClient.retrofit()`, design system, `LenientStringSerializer`, and the doctor package's `QueueState`/`QueueEntry`/`Patient`/`Kpi`/`PatientSearchResult` (with one additive field on `QueueEntry`). Only new role branches in `AppNavHost`.
- **Assistant context handled:** the null-session-context gotcha is addressed — the queue VM fetches `assistants/context` for `chamberId` and degrades gracefully if absent.
- **Write-guardrails:** verification explicitly avoids mutating prod (create patient, check-in, doctor suspend/activate) without user go-ahead — reads are safe, writes gated.
- **Type consistency:** `ApiResult<T>` uniform; DTO field names match APIs and screens; `PortalDestination(route,label,icon,content)` consistent; `QueueEntry.initialDiagnosis` added once and used by both doctor (ignores it) and assistant (edits it).
