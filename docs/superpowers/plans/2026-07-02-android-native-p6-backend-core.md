# Native Android P6 — Backend Console (ops core) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development or executing-plans. Steps use `- [ ]`.

**Goal:** The sixth and FINAL role — makes the native app role-complete. Backend owner (`backend_admin`) gets the platform-ops console: Overview (platform KPIs), Organizations (all clinics + counts + subscription), Users (all platform users, with the mandated `passwordPlain` visible), Payments, Login Logs, Audit. All wired to the live backend and verified on the emulator with the seeded backend-owner account.

**Architecture:** Identical to P2–P5 (proven 5×). Add `BackendApi`/`BackendRepository` (+ DTOs) to `core:data`. Add a `backend` package in `:app` (Container + ViewModels + screens + `backendPortalDestinations`). Extend `AppNavHost` with a `UserRoles.BACKEND_ADMIN` branch. Reuse the role-aware `RootNavHost`, `ApiResult`/`apiCall`, `ApiClient.retrofit()`, design-system components, `LenientStringSerializer`, and the admin `AuditEvent` DTO.

**Tech Stack:** Same as P2. No new libraries.

---

## Context for the implementer

- P0–P5 done, committed, pushed, verified. Five portals work. Mirror `nativeapp/admin/*` (the closest analog — read-heavy console).
- **Live backend:** `https://drchamber-api.vercel.app/api/v1`. Bearer token auto-attached.
- **Seeded backend owner:** phone `01701077793`, password **(the `SEED_OWNER_PASSWORD` it was seeded with)** (NOT `demo1234` — this account uses `ownerPwd` in seed.ts; the old `01710000003`/`demo1234` in prior notes was wrong and 404s). role `backend_admin`, name "Backend Admin (Owner)", home `/backend`.
- **Auth scoping:** `backend_admin` is cross-org — `/platform/*` endpoints return UNFILTERED data (all orgs/users/payments). The client sends no org id. (Backend note: `/platform/*` also has an IP allowlist guard server-side, but the seeded prod deployment has it open — all six endpoints below returned 200 live from this machine.)
- **passwordPlain:** the Users screen must display the `passwordPlain` field — this is a deliberate, user-mandated internal-ops feature (kept intentionally throughout this project). Show it on each user row.
- **Endpoints (research + live-probe verified; `/api/v1` prefix already in base URL):**
  - `GET platform/overview` → `{ organizations, users, successfulPayments, logins }` (live 200 ✓)
  - `GET platform/organizations` → `[{ id, name, slug, supportPhone?, counts:{users,patients,chambers}, subscription:{plan?,status?,renewsAt?}?, createdAt? }]` (live 200 ✓)
  - `GET platform/users` → `[{ id, name, phone, email?, role, active, passwordPlain?, organizationName?, createdAt? }]` (live 200 ✓)
  - `GET platform/payments` → `[{ id, tranId?, organizationName?, amountBdt?, status?, gateway?, paidAt?, createdAt? }]` (live 200, may be empty ✓)
  - `GET platform/login-logs?limit=` → `[{ id, phone?, success, role?, ip?, createdAt? }]` (live 200 ✓)
  - `GET audit?limit=` → `[{ at?, actorName?, actorRole?, action, detail? }]` (live 200 ✓ — reuse admin `AuditEvent`, but note backend audit items may lack `id`, so declare a local shape with `id` optional)

## Scope: this plan vs deferred (P6B)

**In scope (P6):** Overview, Organizations(list), Users(list w/ passwordPlain), Payments(list), Login Logs(list), Audit(list). All read-only.

**Deferred to P6B (named):** Organization detail + all mutations (create/edit/delete org, subscription patch, doctor subscription, user create/edit/reset-pw/delete/toggle), Subscriptions/Plans CRUD, payment verify/refund/receipt, Status/health screen (the `/health` endpoint is at the ROOT, not `/api/v1`, so it needs a separate base-URL handling — deferred), Doctors/Patients/Prescriptions/Reports/Chambers/Drugs platform lists, gateway/SMS/email/push/storage/AI config, Backups, Feature Flags, Webhooks, API Map, Notifications broadcast, all export/import/reset ops, CMS, FAQ, Account.

---

### Task 1: Backend DTOs + BackendApi + BackendRepository (`core:data`)

**Files:**
- Create: `core/data/.../backend/BackendDtos.kt`, `BackendApi.kt`, `BackendRepository.kt`

- [ ] **Step 1: `BackendDtos.kt`**:
```kotlin
package health.connectedcare.nativeapp.data.backend

import health.connectedcare.nativeapp.data.doctor.LenientStringSerializer
import kotlinx.serialization.Serializable

@Serializable
data class PlatformOverview(
    val organizations: Int = 0,
    val users: Int = 0,
    val successfulPayments: Int = 0,
    val logins: Int = 0,
)

@Serializable
data class OrgCounts(val users: Int = 0, val patients: Int = 0, val chambers: Int = 0)

@Serializable
data class OrgSub(
    val plan: String? = null,
    val status: String? = null,
    val renewsAt: String? = null,
)

@Serializable
data class PlatformOrg(
    val id: String,
    val name: String = "",
    val slug: String? = null,
    val supportPhone: String? = null,
    val counts: OrgCounts = OrgCounts(),
    val subscription: OrgSub? = null,
    val createdAt: String? = null,
)

@Serializable
data class PlatformUser(
    val id: String,
    val name: String = "",
    val phone: String? = null,
    val email: String? = null,
    val role: String? = null,
    val active: Boolean = true,
    val passwordPlain: String? = null,
    val organizationName: String? = null,
    val createdAt: String? = null,
)

@Serializable
data class PlatformPayment(
    val id: String,
    val tranId: String? = null,
    val organizationName: String? = null,
    @Serializable(with = LenientStringSerializer::class) val amountBdt: String? = null,
    val status: String? = null,
    val gateway: String? = null,
    val paidAt: String? = null,
    val createdAt: String? = null,
)

@Serializable
data class LoginLog(
    val id: String? = null,
    val phone: String? = null,
    val success: Boolean = false,
    val role: String? = null,
    val ip: String? = null,
    val createdAt: String? = null,
)

@Serializable
data class BackendAudit(
    val id: String? = null,
    val at: String? = null,
    val actorName: String? = null,
    val actorRole: String? = null,
    val action: String = "",
    val detail: String? = null,
)
```

- [ ] **Step 2: `BackendApi.kt`**:
```kotlin
package health.connectedcare.nativeapp.data.backend

import retrofit2.http.GET
import retrofit2.http.Query

interface BackendApi {
    @GET("platform/overview") suspend fun overview(): PlatformOverview
    @GET("platform/organizations") suspend fun organizations(): List<PlatformOrg>
    @GET("platform/users") suspend fun users(): List<PlatformUser>
    @GET("platform/payments") suspend fun payments(): List<PlatformPayment>
    @GET("platform/login-logs") suspend fun loginLogs(@Query("limit") limit: Int): List<LoginLog>
    @GET("audit") suspend fun audit(@Query("limit") limit: Int): List<BackendAudit>
}
```

- [ ] **Step 3: `BackendRepository.kt`** (factory + apiCall wrappers):
```kotlin
package health.connectedcare.nativeapp.data.backend

import health.connectedcare.nativeapp.auth.TokenStore
import health.connectedcare.nativeapp.network.ApiClient
import health.connectedcare.nativeapp.network.ApiResult
import health.connectedcare.nativeapp.network.apiCall

fun createBackendRepository(tokenStore: TokenStore): BackendRepository =
    BackendRepository(ApiClient.retrofit(tokenStore).create(BackendApi::class.java))

class BackendRepository(private val api: BackendApi) {
    suspend fun overview(): ApiResult<PlatformOverview> = apiCall { api.overview() }
    suspend fun organizations(): ApiResult<List<PlatformOrg>> = apiCall { api.organizations() }
    suspend fun users(): ApiResult<List<PlatformUser>> = apiCall { api.users() }
    suspend fun payments(): ApiResult<List<PlatformPayment>> = apiCall { api.payments() }
    suspend fun loginLogs(limit: Int = 100): ApiResult<List<LoginLog>> = apiCall { api.loginLogs(limit) }
    suspend fun audit(limit: Int = 50): ApiResult<List<BackendAudit>> = apiCall { api.audit(limit) }
}
```

- [ ] **Step 4: Compile `core:data` + commit**
```bash
cd "android/connected-care"
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :core:data:compileDebugKotlin --continue
git add android/connected-care/core/data
git commit -m "feat(android): BackendApi + BackendRepository + DTOs (P6)"
```

---

### Task 2: Backend portal in `:app`

**Files (under `app/.../backend/`):** `BackendContainer.kt`, `BackendViewModels.kt`, `BackendScreens.kt`, `BackendPortal.kt`

- [ ] **Step 1: `BackendContainer`** — mirror AdminContainer with `createBackendRepository`.

- [ ] **Step 2: `BackendViewModels.kt`** — six VMs (same `UiState`/`StateFlow`/`ApiResult`-`when` template as admin): `BackendOverviewViewModel`, `BackendOrgsViewModel`, `BackendUsersViewModel`, `BackendPaymentsViewModel`, `BackendLoginLogsViewModel`, `BackendAuditViewModel`. Each has `load()`. All read-only.

- [ ] **Step 3: `BackendScreens.kt`** — reuse the design-system patterns:
  - `BackendOverviewScreen`: four `CcStatTile`s (Organizations, Users, Payments, Logins from `platform/overview`).
  - `BackendOrgsScreen`: org `CcCard` list (name + slug + counts "N users · N patients · N chambers" + subscription `CcStatusPill`).
  - `BackendUsersScreen`: user `CcCard` list (`CcAvatar`+name+role+org, active pill, phone, AND `passwordPlain` shown in a monospace-ish small line labeled "pw:" — this is the mandated internal-ops feature).
  - `BackendPaymentsScreen`: payment `CcCard` list (org + amount + status pill + tranId + createdAt); empty-state "No payments." if empty.
  - `BackendLoginLogsScreen`: login-log `CcCard` list (phone + role + success/fail pill + ip + createdAt).
  - `BackendAuditScreen`: audit `CcCard` list (action + actorName/actorRole + detail + at). (Same shape as AdminAuditScreen — copy it.)

- [ ] **Step 4: `BackendPortal.kt`** — `rememberVm` helper + `backendPortalDestinations(container)`:
  - `overview` → `BackendOverviewScreen` (`Icons.Filled.Dashboard`)
  - `orgs` → `BackendOrgsScreen` (`Icons.Filled.Business`)
  - `users` → `BackendUsersScreen` (`Icons.Filled.People`)
  - `payments` → `BackendPaymentsScreen` (`Icons.Filled.Payments`)
  - `logins` → `BackendLoginLogsScreen` (`Icons.Filled.Login`)
  - `audit` → `BackendAuditScreen` (`Icons.Filled.History`)

- [ ] **Step 5: Commit** (compile at Task 3).
```bash
git add android/connected-care/app
git commit -m "feat(android): Backend console — Overview/Orgs/Users/Payments/Logins/Audit (P6)"
```

---

### Task 3: Wire into `AppNavHost` + full compile

- [ ] **Step 1:** Add the backend branch to `AppNavHost`'s `when(s.user.role)` (before `else`):
```kotlin
                UserRoles.BACKEND_ADMIN -> {
                    val c = remember { BackendContainer(context) }
                    RootNavHost(destinations = backendPortalDestinations(c), headerTitle = s.user.name, onLogout = onLogout)
                }
```
Add imports `health.connectedcare.nativeapp.backend.BackendContainer`, `...backend.backendPortalDestinations`.

- [ ] **Step 2: Full app compile**
```bash
cd "android/connected-care"
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew :app:compileDebugKotlin --continue
```
Expected `BUILD SUCCESSFUL`; fix errors before proceeding.

- [ ] **Step 3: Commit**
```bash
git add android/connected-care/app
git commit -m "feat(android): wire Backend console into role-aware shell — app is now role-complete (P6)"
```

---

### Task 4: Build, install, live verification gate

Same discipline — screenshots per claim; clean compile ≠ done.

- [ ] **Step 1: Assemble + install** (boot `cc_p0` if needed).
- [ ] **Step 2:** Log in `01701077793` / **(the `SEED_OWNER_PASSWORD` it was seeded with)** (clear app data first; NOTE the non-demo password). Confirm backend drawer (Overview/Organizations/Users/Payments/Login logs/Audit + Log out, header = "Backend Admin (Owner)"). Screenshot drawer.
- [ ] **Step 3: Overview** loads live KPIs (organizations/users/payments/logins). Screenshot. If spinner/error, `adb logcat -d | grep -iE "platform|okhttp" | tail -30`.
- [ ] **Step 4: Organizations** — list of real orgs with counts + subscription pills. Screenshot.
- [ ] **Step 5: Users** — list of platform users; confirm `passwordPlain` is visible on rows (the mandated feature). Screenshot.
- [ ] **Step 6: Login logs** — recent sign-in attempts with success/fail pills. Screenshot.
- [ ] **Step 7: Audit** — platform audit list. Screenshot.
- [ ] **Step 8: Back-nav** — from a non-start drawer screen, system back → start, app stays open (`dumpsys window | grep mCurrentFocus` still the app).
- [ ] **Step 9: Stop-and-fix gate** — any crash/spinner/wrong-back/blank-where-data-expected → fix. Watch number-vs-string JSON (apply `LenientStringSerializer` — already pre-applied to `amountBdt`).
- [ ] **Step 10: Save screenshots + commit + push**
```bash
mkdir -p android/connected-care/docs/verification/p6
cp /tmp/p6-*.png android/connected-care/docs/verification/p6/
git add android/connected-care/docs/verification/p6
git commit -m "test(android): P6 backend console live verification — all 6 roles now complete"
git push origin main
```

---

## Self-review notes (completed during plan writing)

- **Spec coverage:** Backend Overview/Orgs/Users/Payments/Logins/Audit each map to Task 2/3 + Task 4 verification. Deferred items enumerated in Scope.
- **All read-only:** zero mutation endpoints in P6, so live verification is fully safe against prod (no test data written).
- **Reuses everything:** `apiCall`/`ApiResult`, `ApiClient.retrofit()`, design system, `LenientStringSerializer`. Only a new role branch in `AppNavHost`.
- **Honors the passwordPlain mandate:** the Users screen surfaces `passwordPlain`, matching the user's repeated instruction that this internal-ops feature stay visible.
- **Correct credential baked into verification:** Task 4 uses `01701077793`/`$SEED_OWNER_PASSWORD` (the real seeded backend owner), not the stale `01710000003`/`demo1234`.
- **Type consistency:** `ApiResult<T>` uniform; DTO fields match APIs and screens; `PortalDestination` consistent; `amountBdt` uses `LenientStringSerializer` (payments amount is numeric in JSON).
