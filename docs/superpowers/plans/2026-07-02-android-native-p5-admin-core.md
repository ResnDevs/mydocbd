# Native Android P5 — Admin Portal (ops core) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development or executing-plans. Steps use `- [ ]`.

**Goal:** The fifth role on the role-aware shell. Admin (clinic administrator): Dashboard (org KPIs + top doctors + recent activity), Patients (search + paged list + detail drill-in with history), Staff (doctors/assistants/admins list with activate/deactivate), Audit log (recent actions). All wired to the live backend and verified on the emulator with the seeded admin account.

**Architecture:** Identical to P2–P4 (proven 4×). Add `AdminApi`/`AdminRepository` (+ DTOs) to `core:data`. Add an `admin` package in `:app` (Container + ViewModels + screens + `adminPortalDestinations`) with a patients→detail drill-in NavHost. Extend `AppNavHost` with a `UserRoles.ADMIN` branch. Reuse the role-aware `RootNavHost`, `ApiResult`/`apiCall`, `ApiClient.retrofit()`, design-system components, and `LenientStringSerializer`. Reuse the doctor package's `Patient`/`HistoryEvent`/`PatientSearchResult`/`Kpi` DTOs.

**Tech Stack:** Same as P2. No new libraries.

---

## Context for the implementer

- P0–P4 done, committed, pushed, verified. Four portals work. Modules: `app`, `core:{designsystem,navigation,model,auth,network,data}`. Mirror `nativeapp/doctor/*` (the richest reference, has the drill-in NavHost pattern).
- **Live backend:** `https://drchamber-api.vercel.app/api/v1`. Bearer token auto-attached.
- **Seeded admin (`demo1234`):** `01710000002`, role `admin`, name "Platform Staff (Admin)", home `/admin`, org "Popular Diagnostics". This org has REAL seeded patients (unlike the doctor demo), so the admin screens will show populated data.
- **Auth scoping:** admin endpoints derive the org from JWT `orgId`; the client sends NO org id. Patient/staff/audit lists are auto-scoped to the admin's org.
- **Endpoints (research + live-probe verified; `/api/v1` prefix already in base URL):**
  - `GET dashboard/admin` → `{ title, subtitle, kpis:[{value,label}], topDoctors:[{name,initials,specialty,branch,patientCount}], recentActivity:[{actor,action,timeAgo}] }` (live 200 ✓)
  - `GET patients?page=&limit=` → `{ items:[patient], total, page, limit, totalPages, hasMore }` (live 200, real data ✓)
  - `GET patients/search?q=&limit=` → bare array OR `{items:[]}` — use the tolerant `PatientSearchResult`
  - `GET patients/{id}` → patient; `GET patients/{id}/history` → `[{ type, date, actor, details }]`
  - `GET admin/staff` → `[{ id, name, email?, role, branch?, lastActive?, active }]`
  - `PATCH admin/users/{id}` body `{ active }` → updated user
  - `GET audit?limit=50` → `[{ id, at, actorName?, actorRole?, action, detail? }]` (live 200 ✓)

## Scope: this plan vs deferred (P5B)

**In scope (P5):** Admin Dashboard, Patients(list+search+detail), Staff(list + activate/deactivate), Audit log.

**Deferred to P5B (named):** Doctors CRUD (add/edit/delete), Chambers, Drugs formulary, Payments (verify/receipt/refund), Analytics charts, Org Settings edit, Gateway config, Blood-admin, Queue live monitor, Appointments table, all platform-only screens (Platform Users/Orgs/Messages, Login Logs), CMS, Faq, staff-invite form.

---

### Task 1: Admin DTOs + AdminApi + AdminRepository (`core:data`)

**Files:**
- Create: `core/data/.../admin/AdminDtos.kt`, `AdminApi.kt`, `AdminRepository.kt`

- [ ] **Step 1: `AdminDtos.kt`** — reuse doctor `Patient`/`PatientPage`/`PatientSearchResult`/`HistoryEvent`/`Kpi`:
```kotlin
package health.connectedcare.nativeapp.data.admin

import health.connectedcare.nativeapp.data.doctor.Kpi
import health.connectedcare.nativeapp.data.doctor.LenientStringSerializer
import kotlinx.serialization.Serializable

@Serializable
data class TopDoctor(
    val name: String = "",
    val initials: String? = null,
    val specialty: String? = null,
    val branch: String? = null,
    @Serializable(with = LenientStringSerializer::class) val patientCount: String? = null,
)

@Serializable
data class ActivityItem(
    val actor: String = "",
    val action: String = "",
    val timeAgo: String? = null,
)

@Serializable
data class AdminDashboard(
    val title: String? = null,
    val subtitle: String? = null,
    val kpis: List<Kpi> = emptyList(),
    val topDoctors: List<TopDoctor> = emptyList(),
    val recentActivity: List<ActivityItem> = emptyList(),
)

@Serializable
data class StaffMember(
    val id: String,
    val name: String = "",
    val email: String? = null,
    val role: String? = null,
    val branch: String? = null,
    val lastActive: String? = null,
    val active: Boolean = true,
)

@Serializable
data class SetActiveBody(val active: Boolean)

@Serializable
data class AdminHistoryEvent(
    val type: String? = null,
    val date: String? = null,
    val actor: String? = null,
    val details: String? = null,
)

@Serializable
data class AuditEvent(
    val id: String,
    val at: String? = null,
    val actorName: String? = null,
    val actorRole: String? = null,
    val action: String = "",
    val detail: String? = null,
)
```

- [ ] **Step 2: `AdminApi.kt`** (reuse doctor `Patient`/`PatientPage`/`PatientSearchResult`):
```kotlin
package health.connectedcare.nativeapp.data.admin

import health.connectedcare.nativeapp.data.doctor.Patient
import health.connectedcare.nativeapp.data.doctor.PatientPage
import health.connectedcare.nativeapp.data.doctor.PatientSearchResult
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.PATCH
import retrofit2.http.Path
import retrofit2.http.Query

interface AdminApi {
    @GET("dashboard/admin") suspend fun dashboard(): AdminDashboard
    @GET("patients") suspend fun patients(@Query("page") page: Int, @Query("limit") limit: Int): PatientPage
    @GET("patients/search") suspend fun searchPatients(@Query("q") q: String, @Query("limit") limit: Int): PatientSearchResult
    @GET("patients/{id}") suspend fun patient(@Path("id") id: String): Patient
    @GET("patients/{id}/history") suspend fun patientHistory(@Path("id") id: String): List<AdminHistoryEvent>
    @GET("admin/staff") suspend fun staff(): List<StaffMember>
    @PATCH("admin/users/{id}") suspend fun setUserActive(@Path("id") id: String, @Body body: SetActiveBody): StaffMember
    @GET("audit") suspend fun audit(@Query("limit") limit: Int): List<AuditEvent>
}
```

- [ ] **Step 3: `AdminRepository.kt`** (factory + apiCall wrappers, mirror DoctorRepository):
```kotlin
package health.connectedcare.nativeapp.data.admin

import health.connectedcare.nativeapp.auth.TokenStore
import health.connectedcare.nativeapp.data.doctor.Patient
import health.connectedcare.nativeapp.data.doctor.PatientPage
import health.connectedcare.nativeapp.data.doctor.PatientSearchResult
import health.connectedcare.nativeapp.network.ApiClient
import health.connectedcare.nativeapp.network.ApiResult
import health.connectedcare.nativeapp.network.apiCall

fun createAdminRepository(tokenStore: TokenStore): AdminRepository =
    AdminRepository(ApiClient.retrofit(tokenStore).create(AdminApi::class.java))

class AdminRepository(private val api: AdminApi) {
    suspend fun dashboard(): ApiResult<AdminDashboard> = apiCall { api.dashboard() }
    suspend fun patients(page: Int, limit: Int = 50): ApiResult<PatientPage> = apiCall { api.patients(page, limit) }
    suspend fun searchPatients(q: String): ApiResult<PatientSearchResult> = apiCall { api.searchPatients(q, 50) }
    suspend fun patient(id: String): ApiResult<Patient> = apiCall { api.patient(id) }
    suspend fun patientHistory(id: String): ApiResult<List<AdminHistoryEvent>> = apiCall { api.patientHistory(id) }
    suspend fun staff(): ApiResult<List<StaffMember>> = apiCall { api.staff() }
    suspend fun setUserActive(id: String, active: Boolean): ApiResult<StaffMember> = apiCall { api.setUserActive(id, SetActiveBody(active)) }
    suspend fun audit(limit: Int = 50): ApiResult<List<AuditEvent>> = apiCall { api.audit(limit) }
}
```

- [ ] **Step 4: Compile `core:data` + commit**
```bash
cd "android/connected-care"
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :core:data:compileDebugKotlin --continue
git add android/connected-care/core/data
git commit -m "feat(android): AdminApi + AdminRepository + DTOs (P5)"
```

---

### Task 2: Admin portal in `:app`

**Files (under `app/.../admin/`):** `AdminContainer.kt`, `AdminViewModels.kt`, `AdminScreens.kt`, `AdminPortal.kt`

- [ ] **Step 1: `AdminContainer`** — mirror DoctorContainer with `createAdminRepository`.

- [ ] **Step 2: `AdminViewModels.kt`** — four VMs, same `UiState`/`StateFlow`/`ApiResult`-`when` template:
  - `AdminDashboardViewModel`: `load()` → dashboard.
  - `AdminPatientsViewModel`: paged list + debounced `search(q)` (mirror the doctor `PatientsViewModel` exactly).
  - `AdminPatientDetailViewModel`: `load(id)` → patient + history (parallel).
  - `AdminStaffViewModel`: `load()` → staff; `toggleActive(id, active)` → setUserActive then refresh.
  - `AdminAuditViewModel`: `load()` → audit list.

- [ ] **Step 3: `AdminScreens.kt`** — reuse the `ScreenState`/`SectionTitle`/design-system patterns:
  - `AdminDashboardScreen`: title/subtitle header, KPI `CcStatTile` row, "Top doctors" list (`CcAvatar`+name+specialty+patientCount pill), "Recent activity" list (actor + action + timeAgo).
  - `AdminPatientsScreen`: search field + paged `CcCard` list (avatar + name + age/sex/blood + phone), row tap → `onOpenPatient(id)`. (Mirror doctor PatientsScreen.)
  - `AdminPatientDetailScreen`: demographics `CcCard` + allergy pills + history list. Read-only (no prescribe).
  - `AdminStaffScreen`: staff `CcCard` list (avatar + name + role + branch) each with active/suspended `CcStatusPill` + Activate/Suspend button → `vm.toggleActive(id, !active)`.
  - `AdminAuditScreen`: audit `CcCard` list (action bold + actorName/actorRole + detail + at).

- [ ] **Step 4: `AdminPortal.kt`** — `rememberVm` helper + `adminPortalDestinations(container)`:
  - `dashboard` → `AdminDashboardScreen` (`Icons.Filled.Dashboard`)
  - `patients` → inner NavHost: `patients_list` → `AdminPatientsScreen`, `patient/{id}` → `AdminPatientDetailScreen` (`Icons.Filled.People`)
  - `staff` → `AdminStaffScreen` (`Icons.Filled.Badge`)
  - `audit` → `AdminAuditScreen` (`Icons.Filled.History`)

- [ ] **Step 5: Commit** (compile at Task 3).
```bash
git add android/connected-care/app
git commit -m "feat(android): Admin portal — Dashboard/Patients/Staff/Audit (P5)"
```

---

### Task 3: Wire into `AppNavHost` + full compile

- [ ] **Step 1:** Add the admin branch to `AppNavHost`'s `when(s.user.role)` (before the `else`):
```kotlin
                UserRoles.ADMIN -> {
                    val c = remember { AdminContainer(context) }
                    RootNavHost(destinations = adminPortalDestinations(c), headerTitle = s.user.name, onLogout = onLogout)
                }
```
Add imports `health.connectedcare.nativeapp.admin.AdminContainer`, `...admin.adminPortalDestinations`.

- [ ] **Step 2: Full app compile**
```bash
cd "android/connected-care"
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :app:compileDebugKotlin --continue
```
Expected `BUILD SUCCESSFUL`; fix errors before proceeding.

- [ ] **Step 3: Commit**
```bash
git add android/connected-care/app
git commit -m "feat(android): wire Admin portal into role-aware shell (P5)"
```

---

### Task 4: Build, install, live verification gate

Same discipline — screenshots per claim; clean compile ≠ done.

- [ ] **Step 1: Assemble + install** (boot `cc_p0` if needed).
- [ ] **Step 2:** Log in `01710000002`/`demo1234` (clear app data first). Confirm admin drawer (Dashboard/Patients/Staff/Audit + Log out, header = "Platform Staff (Admin)"). Screenshot drawer.
- [ ] **Step 3: Dashboard** loads live (title, KPIs, top doctors, recent activity — this org has real data). Screenshot. If spinner/error, `adb logcat -d | grep -iE "dashboard|okhttp" | tail -30`.
- [ ] **Step 4: Patients** — list shows real seeded patients; search narrows; tap a patient → detail loads demographics + history; system back → list, app stays open. Screenshot list, detail, post-back.
- [ ] **Step 5: Staff** — list loads with active/suspended pills. Do NOT toggle against prod unless the user okays (mutates real staff state). Screenshot.
- [ ] **Step 6: Audit** — recent actions list loads. Screenshot.
- [ ] **Step 7: Stop-and-fix gate** — any crash/spinner/wrong-back/blank-where-data-expected → fix before done. Watch for number-vs-string JSON (apply `LenientStringSerializer`).
- [ ] **Step 8: Save screenshots + commit + push**
```bash
mkdir -p android/connected-care/docs/verification/p5
cp /tmp/p5-*.png android/connected-care/docs/verification/p5/
git add android/connected-care/docs/verification/p5
git commit -m "test(android): P5 admin portal live verification"
git push origin main
```

---

## Self-review notes (completed during plan writing)

- **Spec coverage:** Admin Dashboard/Patients/Staff/Audit each map to Task 2/3 + Task 4 verification. Deferred items enumerated in Scope.
- **Reuses everything:** `apiCall`/`ApiResult`, `ApiClient.retrofit()`, design system, `LenientStringSerializer`, doctor `Patient`/`PatientPage`/`PatientSearchResult`/`Kpi`, and the doctor drill-in NavHost pattern. Only a new role branch in `AppNavHost`.
- **Low mutation risk:** admin is a read-mostly console; the only write (staff toggle) is gated in verification against prod.
- **Real-data advantage:** the admin org has seeded patients, so Patients/detail will actually populate (verifies drill-in + back-nav with real content, unlike the empty doctor demo).
- **Type consistency:** `ApiResult<T>` uniform; DTO fields match APIs and screens; `PortalDestination` consistent; reused doctor DTOs are additive-compatible.
