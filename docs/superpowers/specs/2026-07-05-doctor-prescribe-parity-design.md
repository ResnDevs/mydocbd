# Doctor Prescribe Compose Parity — Design

**Goal:** Bring the native Android Doctor "Prescribe" screen to feature parity with the web app's `PrescriptionPage.tsx`, and fix a real correctness bug found during research: the native app currently never actually issues a prescription — it only ever calls the draft-create endpoint.

## The bug

`DoctorApi.issuePrescription()` is `@POST("prescriptions")`, which the backend (`backend/apps/api/src/routes/prescriptions.ts:121`) treats as **create-draft** (`status: 'draft'`). The real issue step is a separate endpoint, `POST /prescriptions/:id/issue` (`prescriptions.ts:206`), which generates the share token, sends the SMS, creates the patient notification/history events, and returns `{ sms: { phone, sent }, portal: { registered } }`. The native `PrescribeViewModel.issue()` never calls it. Every prescription a doctor "issues" from the native app today silently sits as an unissued draft — no SMS, no patient notification, nothing reaches the patient.

## Backend contract (already exists — reference for wiring, not new backend work)

- `GET /patients/:patientId/prescriptions/draft` → `{ draft: PrescriptionDto | null, queueInitialDiagnosis: string | null }`
- `POST /prescriptions` → create draft. Body: `{ patientId, dx?, advice?, clinicalNote?, lines?: RxLine[] }` → `PrescriptionDto`
- `PUT /prescriptions/:id` → update existing draft. Same body shape (no `patientId`). Only works while `status == 'draft'`.
- `POST /prescriptions/:id/issue` → issue. Body: `{ clinicalNote?, advice?, dx? }` (optional final overrides) → `PrescriptionDto & { sms: { sent, phone, shareUrl }, email: { sent, to? }, portal: { registered } }`
- `RxLine`: `{ name, generic?, dose, timing, duration, drugId? }` — note **`timing` exists on the backend today; the native `PrescriptionLine` DTO is missing it entirely.**

## Native data layer changes (`core/data/.../doctor/DoctorDtos.kt`, `DoctorApi.kt`, `DoctorRepository.kt`)

- `PrescriptionLine`: add `val timing: String? = null`.
- New `PrescriptionDraft` DTO mirroring `PrescriptionDto`: `id, patientId, dx, advice: List<String>, clinicalNote, status, shareUrl, lines: List<PrescriptionLine>`.
- New `PrescriptionDraftLoad`: `draft: PrescriptionDraft?, queueInitialDiagnosis: String?`.
- New `SaveDraftBody`: `patientId?, dx, advice, clinicalNote, lines` (patientId only sent on create).
- New `IssueBody`: `clinicalNote?, advice?, dx?`.
- New `IssueResult`: `id, shareUrl, sms: SmsInfo(sent, phone), portal: PortalInfo(registered)`.
- `DoctorApi` additions: `fetchDraft(patientId)`, `createDraft(body)`, `updateDraft(id, body)`, `issueDraft(id, body)`. Remove the old single-shot `issuePrescription`.
- `DoctorRepository`: wrap each in `ApiResult`.

## `PrescribeViewModel` rewrite

State gains: `meds: List<MedLine>` (id, name, generic, dose, timing, duration, custom flag), `advice: List<String>`, `adviceDraft: String`, `clinicalNote: String`, `draftId: String?`, `lastSavedAt: String?`, `saving: Boolean`, `showIssueConfirm: Boolean`, `interactionWarnings: List<String>` (derived), `pendingAllergyConflict: PendingMed?` (drug waiting on allergy confirm), `issuedPhone: String?`, `issuedPortalRegistered: Boolean?`.

- `load(patientId, allergies)`: call `fetchDraft`; populate `draftId`/`dx`/`advice`/`clinicalNote`/`meds` if a draft exists, else pre-fill `dx` from `queueInitialDiagnosis`.
- `addLine(drug)`: check allergy conflict (drug name/generic vs patient allergies) — if conflict, set `pendingAllergyConflict` and wait for explicit confirm/cancel instead of a JS `window.confirm`; apply remembered per-medicine defaults (`MedicineDefaultsStore`) or class-inferred defaults, falling back to global defaults (`1+0+0` / `After meal` / `30 days`).
- `addCustomMedicine(name, generic)`.
- `updateMedField(id, field, value)`: update the line, persist new value as that medicine's remembered default.
- `removeLine(id)`.
- `addAdviceLine(text?)` / `removeAdvice(index)`; suggested list ported from web's `COMMON_ADVICE`.
- `setClinicalNote(text)`.
- Auto-save: 2.5s debounce on any of dx/meds/advice/adviceDraft/clinicalNote → `persistDraft()` (create if no `draftId`, else update), silent on failure (matches web).
- `saveDraftNow()`: manual save, shows a toast-equivalent message.
- `requestIssue()`: sets `showIssueConfirm = true` (guarded: no-op if `meds.isEmpty()`).
- `confirmIssue(patientId)`: persist draft first if dirty, then `issueDraft`; on success store `issuedShareUrl`/`issuedPhone`/`issuedPortalRegistered`, clear `showIssueConfirm`.

## Interaction warnings — direct port, no backend

New `PrescriptionRules.kt` (app `doctor` package) ports `frontend/apps/web/src/lib/drug-interactions.ts` rule-for-rule: duplicate-generic detection, NSAID+anticoagulant, multiple NSAIDs, ACE-inhibitor+potassium-sparing. Pure function `computeInteractionWarnings(meds: List<MedLine>): List<String>`, recomputed whenever `meds` changes.

## Medicine defaults store

New `MedicineDefaultsStore` (SharedPreferences-backed, JSON blob of `medicineName -> {dose,timing,duration}`), read/written by `addLine`/`updateMedField`. **Scope-down from web:** web keys this per-doctor-user-id in `localStorage`; native uses one on-device store with no per-doctor keying, since a doctor's phone is realistically single-user. Constants (`DEFAULT_DOSE = "1+0+0"`, `DEFAULT_TIMING = "After meal"`, `DEFAULT_DURATION = "30 days"`, `COMMON_ADVICE`, `TIMING_OPTIONS`, class-inferred defaults for antibiotic/analgesic/antipyretic/antihistamine/antacid/antihypertensive/antidiabetic) ported as-is from `frontend/apps/web/src/lib/prescription-options.ts` and `medicine-defaults.ts`.

## `DoctorPrescribeScreen` UI rewrite

Numbered sections matching web (1 Diagnosis, 2 Medicines, 3 Advice, 4 Clinical note):

1. Diagnosis textarea + "pre-filled from intake" hint when applicable.
2. Interaction-warning banner (if any) at the top of the section. Drug search field + dropdown (name, generic, strength, manufacturer, price) with a "not found → add as custom" row when results are empty and query is non-blank. Each medicine line shows name/generic plus 3 fields (dose, timing, duration) — editable text fields backed by the option lists above — and a remove button.
3. Advice: existing tags with remove ×; suggested quick-add chips (disabled once already added); custom input + Add button.
4. Clinical note textarea.

Bottom bar: error text if present → "Save draft" (outlined) + "Issue prescription" (filled) buttons → autosave status line ("Saving…" / "Saved HH:MM" / "Draft auto-saves"). Tapping Issue with medicines present opens an `AlertDialog` confirm (irreversible action, matches the destructive-action pattern already used elsewhere in this app) before firing `confirmIssue`. Success screen extended to show `"Prescription issued · SMS sent to +88 {phone}. {registered ? "Available in patient portal." : "Patient will use the SMS link."}"`, matching the web toast text.

## Explicitly out of scope this pass

- PDF letterhead preview panel and native print integration (both "Large" per the audit; print has weak fit on a phone workflow vs. a clinic desktop). Revisit if requested later.
- Per-doctor (vs per-device) medicine-defaults keying — see scope-down above.

## Testing

Manual verification on the emulator against the live production API: open Prescribe for a patient with no draft (confirm intake-diagnosis pre-fill if applicable), add a drug that conflicts with a patient allergy (confirm the block/override prompt appears), add two interacting drugs (confirm the warning banner appears), edit dose/timing/duration on a line and re-add the same drug for a different patient (confirm the remembered default applied), add advice via suggestion chip and via custom input, add a clinical note, let auto-save fire (confirm "Saved HH:MM" appears), force-close and reopen Prescribe for the same patient (confirm the draft reloads), tap Issue (confirm dialog appears), confirm (verify the success screen shows the real SMS phone and that this exercises the actual `/issue` endpoint — check the created prescription's `status` is `issued` and `shareToken` is set, e.g. via a `GET /prescriptions/:id` check or the backend admin Prescriptions list).
