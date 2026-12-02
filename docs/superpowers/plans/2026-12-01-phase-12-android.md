# Phase 12 — Android: clinical notes, typed action engine, and Phases 2–11 screens

> Step plan for Phase 12 of `2026-11-12-complete-what-is-left.md` (owner decision Q5). Written after reading `android/mydocbd/settings.gradle.kts`, `app/src/main/java/com/mydocbd/app/{HospitalModules,Portals}.kt`, `core/ui/src/main/java/com/mydocbd/ui/{DataScreens,Json,Primitives,Widgets,Remote}.kt`, `core/data/src/main/java/com/mydocbd/data/DynamicRepository.kt`, `feature/doctor/src/main/java/com/mydocbd/feature/doctor/{DoctorScreens,DoctorViewModels}.kt`, and the corresponding backend routes (`clinical-notes.ts`, `observations.ts`, `equipment.ts`, `hr.ts`, `hr-loans.ts`, `hr-roster.ts`, `procurement.ts`, `work-orders.ts`, `incidents.ts`, `blood-cold-chain.ts`, `lab-qc.ts`, `inventory.ts`, `outbox.ts`, `branches.ts`, `interop.ts`).

## What reading the code settled

- **Module boundaries:** `:core:ui` has no network dependency and receives suspend lambdas (`JsonFetch = suspend (String) -> Result<JsonElement>`). The new action engine follows the same rule by accepting `JsonSubmit = suspend (String, JsonObject) -> Result<JsonElement>` (wired to `c.dynamic::post` in `:app`).
- **List engine hook:** `RemoteListScreen` in `core/ui/DataScreens.kt` already exposes `rowAction: (@Composable (JsonObject) -> Unit)?` inside each row's expanded detail block, and owns `paged.reload`. Adding `actions: List<ActionSpec>` and `submit: JsonSubmit?` directly on `RemoteListScreen` lets any action trigger `paged.reload()` automatically after a successful write.
- **Patients screen:** `DoctorPatientsScreen` in `feature/doctor/DoctorScreens.kt` renders a flat `LazyColumn` of patients with no tap handler. Navigating to per-patient clinical notes via local selected-patient state inside `DoctorPatientsScreen` avoids breaking `:core:navigation` (`PortalDestination`).
- **Scope boundary (Q5):** Money, blood release, theatre checklist, and payroll approval stay web-only. Only the six bounded clinical/operational writes move to Android.
- **Local build prerequisite:** No Java 21 JDK is currently installed on this machine (`/usr/libexec/java_home -V` finds none, and `/Applications/Android Studio.app` is absent). Installing Java 21 (e.g., Android Studio JBR or `openjdk@21`) is required before running Gradle verification.

## Decisions

| Area | Decision |
|---|---|
| Action engine | New `ActionEngine.kt` in `:core:ui` with `ActionSpec`, `ActionField` (`Text`, `Multiline`, `IntField`, `DecimalField`, `Choice`, `Toggle`), path placeholder interpolation (`{id}`, `{admissionId}`), client-side required/range validation, optional confirmation step, inline error `MdBanner`, and automatic `paged.reload()` on success. |
| Row eligibility | Each `ActionSpec` carries `whenRow: (JsonObject) -> Boolean = { true }` so buttons only render on actionable rows (e.g. `status == "pending"` for leave/requisitions, `acknowledgedAt == null` for escalations, `status != "retired"` for equipment). The server remains authoritative. |
| Clinical notes | New `PatientNotesScreen.kt` in `:feature:doctor` supporting the full `draft -> signed -> amended` lifecycle against `/patients/:id/notes` and `/notes/:id{,/sign,/amend}`. Signing and discarding require confirmation dialogs. |
| Read screens | Add `ListSpec`/`RemoteObjectScreen` destinations in `HospitalModules.kt` and `Portals.kt` for every module added in Phases 2–11 (Lab QC, patient lab results, stock transfers, HR loans/gratuity/roster, staff self-service loans/roster, equipment contracts, work orders, incidents, blood fridges/holds/haemovigilance, notification outbox, branches, and interop analysers/PACS). |

## Tasks

1. **Action engine (`:core:ui`)**
   - Add `core/ui/src/main/java/com/mydocbd/ui/ActionEngine.kt`: `JsonSubmit`, `ActionField` sealed hierarchy, `ActionSpec`, `resolveActionPath(template, row)`, `buildActionPayload(fields, values)`, `RowActionsBar`, and `ActionFormDialog`.
   - Extend `RemoteListScreen` in `core/ui/src/main/java/com/mydocbd/ui/DataScreens.kt` with optional `actions: List<ActionSpec> = emptyList()` and `submit: JsonSubmit? = null`, rendering `RowActionsBar` inside the expanded row detail and calling `paged.reload()` on success.
   - Add unit tests in `core/ui/src/test/java/com/mydocbd/ui/ActionEngineTest.kt` covering path template substitution, missing placeholder handling, typed payload serialization (int, decimal, boolean, string, trimmed text), required/bounds validation, and `whenRow` guards.

2. **Wire Q5 write actions (`:app/HospitalModules.kt`)**
   - **Escalations (`observations/escalations`)**: `Answer` -> `POST observations/escalations/{id}/acknowledge` (`response`, multiline, min 3 chars, confirm), visible when `acknowledgedAt` is null.
   - **Critical care board (`observations/board`)**: `Record observations` -> `POST admissions/{admissionId}/observations` (`respiratoryRate` 0..80, `spo2` 50..100, `onOxygen` toggle, `systolicBp` 30..300, `heartRate` 10..300, `consciousness` choice `A/C/V/P/U`, `temperature` 25..45).
   - **Equipment (`equipment`)**: `Report fault` -> `POST equipment/{id}/faults` (`notes`, multiline, min 3 chars, confirm taking item out of service), visible when `status != "retired"`.
   - **Leave requests (`hr/leave`)**: `Approve` / `Reject` -> `POST hr/leave/{id}/approve` and `/reject` (optional `note` max 300, confirm), visible when `status == "pending"`.
   - **Requisitions (`procurement/requisitions`)**: `Approve` / `Reject` -> `POST procurement/requisitions/{id}/approve` and `/reject` (confirm), visible when `status == "pending"`.

3. **Per-patient Clinical Notes screen (`:feature:doctor` & `:app/Portals.kt`)**
   - Add `feature/doctor/src/main/java/com/mydocbd/feature/doctor/PatientNotesScreen.kt`: loads `GET patients/{patientId}/notes`, lists notes with kind/status badges, supports `New draft` (`POST patients/{id}/notes`), `Edit` (`PATCH notes/{id}`), `Discard` (`DELETE notes/{id}` with confirm), `Sign` (`POST notes/{id}/sign` with confirm), and `Amend` (`POST notes/{id}/amend` with `body` + `reason` >= 3 chars and confirm).
   - Update `DoctorPatientsScreen` in `DoctorScreens.kt` to accept `dynamic: DynamicRepository` and open `PatientNotesScreen` when a patient row is tapped, with a back button returning to the patient list.
   - Update `doctorDestinations` in `Portals.kt` to pass `c.dynamic` into `DoctorPatientsScreen`.

4. **Read screens for Phases 2–11 (`:app/HospitalModules.kt` & `:app/Portals.kt`)**
   - **Lab (`Portals.kt`)**: Lab QC lots (`lab/qc/lots`, collection `lots`).
   - **Patient (`Portals.kt`)**: Released lab results (`me/lab-results`, collection `reports`).
   - **Procurement (`HospitalModules.kt`)**: Stock transfers (`inventory/transfers`, collection `transfers`).
   - **HR (`HospitalModules.kt` & `staffSelfService`)**: Staff loans (`hr/loans`, `loans`), Gratuity (`hr/gratuity`, `employees`), Shift roster (`hr/roster?from=...&to=...`, `shifts`), plus `me/loans` and `me/roster` in `staffSelfService`.
   - **Equipment & Facilities (`HospitalModules.kt`)**: Maintenance contracts (`equipment/contracts`, `contracts`), Work orders (`work-orders`), Incidents (`incidents`, under new `HospitalModule.INCIDENTS`).
   - **Blood bank (`HospitalModules.kt`)**: Fridges (`blood/fridges`, `fridges`), Cold-chain holds (`blood/holds`, `holds`), Haemovigilance (`blood/haemovigilance`, object screen).
   - **Admin (`Portals.kt`)**: Notification outbox (`notifications/outbox`), Branches (`branches`, `branches`), Analysers (`interop/analysers`), PACS (`interop/pacs`).

5. **Verification & docs**
   - Run `./gradlew compileDebugKotlin testDebugUnitTest` (requires Java 21 JDK).
   - Exercise each Q5 action and the clinical notes lifecycle on an emulator against the local API (scratch database).
   - Update `docs/COMPLETION-PLAN.md`, `docs/feature-status.md`, `docs/superpowers/plans/2026-11-12-complete-what-is-left.md`, and `CHANGE_HISTORY.md`, then commit locally with `[skip ci]`.
