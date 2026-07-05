# Doctor Prescribe Compose Parity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the native Doctor Prescribe screen so it actually issues prescriptions (it currently only ever creates a draft), and bring it to feature parity with the web app's diagnosis/medicines/advice/clinical-note compose flow, including allergy conflict checks, drug interaction warnings, and remembered per-medicine dose/timing/duration defaults.

**Architecture:** Extend the existing `core:data` DTOs/API/Repository layer for the real create-draft → update-draft → issue three-endpoint flow; rewrite `PrescribeViewModel` state and logic; rewrite `DoctorPrescribeScreen` UI to the four numbered sections the web app uses. Two new small standalone files hold pure logic (interaction-warning rules, medicine-defaults storage) so the ViewModel stays focused on orchestration.

**Tech Stack:** Kotlin, Jetpack Compose Material3, Retrofit/kotlinx.serialization, SharedPreferences (medicine defaults). No new dependencies.

**Verification method for this codebase:** this project does not use JUnit/unit tests — every prior feature (P0-P8, F1-F7, G1-G6) was verified by `./gradlew :app:compileDebugKotlin` (fast correctness check per task) followed by a live emulator install + screenshot/tap verification at the end. This plan follows that same established pattern rather than introducing new test infrastructure.

---

### Task 1: Extend `PrescriptionLine` with `timing`, add new prescription DTOs

**Files:**
- Modify: `android/connected-care/core/data/src/main/java/health/connectedcare/nativeapp/data/doctor/DoctorDtos.kt:124-147`

- [ ] **Step 1: Replace the existing `PrescriptionLine`/`IssuePrescriptionBody`/`IssuedPrescription` block**

Replace lines 124-147 (from `@Serializable\ndata class PrescriptionLine(` through the end of `data class IssuedPrescription(...)`) with:

```kotlin
@Serializable
data class PrescriptionLine(
    val name: String,
    val generic: String? = null,
    val dose: String? = null,
    val timing: String? = null,
    val duration: String? = null,
)

@Serializable
data class PrescriptionDraft(
    val id: String,
    val patientId: String? = null,
    val dx: String? = null,
    val advice: List<String> = emptyList(),
    val clinicalNote: String? = null,
    val status: String = "draft",
    val shareUrl: String? = null,
    val lines: List<PrescriptionLine> = emptyList(),
)

@Serializable
data class PrescriptionDraftLoad(
    val draft: PrescriptionDraft? = null,
    val queueInitialDiagnosis: String? = null,
)

@Serializable
data class SaveDraftBody(
    val patientId: String? = null,
    val dx: String? = null,
    val advice: List<String> = emptyList(),
    val clinicalNote: String? = null,
    val lines: List<PrescriptionLine> = emptyList(),
)

@Serializable
data class IssueBody(
    val clinicalNote: String? = null,
    val advice: List<String>? = null,
    val dx: String? = null,
)

@Serializable
data class SmsInfo(val sent: Boolean = false, val phone: String? = null)

@Serializable
data class PortalInfo(val registered: Boolean = false)

@Serializable
data class IssueResult(
    val id: String,
    val shareUrl: String? = null,
    val sms: SmsInfo = SmsInfo(),
    val portal: PortalInfo = PortalInfo(),
)
```

- [ ] **Step 2: Compile check**

Run (with `JAVA_HOME` set to the Studio JBR, as used throughout this project):
```bash
cd "android/connected-care" && export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" && ./gradlew :core:data:compileDebugKotlin
```
Expected: `BUILD SUCCESSFUL` (this module has no other consumer of the old `IssuePrescriptionBody`/`IssuedPrescription` names yet since they're only used in `DoctorApi.kt`/`DoctorRepository.kt`, both edited in the next tasks — a failure here pointing at those files is expected until Task 2/3 land; if it fails anywhere else, stop and fix before proceeding).

---

### Task 2: Rewire `DoctorApi.kt` for the real draft/issue endpoints

**Files:**
- Modify: `android/connected-care/core/data/src/main/java/health/connectedcare/nativeapp/data/doctor/DoctorApi.kt:54-55`

- [ ] **Step 1: Replace the single `issuePrescription` declaration**

Find:
```kotlin
    @POST("prescriptions")
    suspend fun issuePrescription(@Body body: IssuePrescriptionBody): IssuedPrescription
```

Replace with:
```kotlin
    @GET("patients/{patientId}/prescriptions/draft")
    suspend fun fetchDraft(@Path("patientId") patientId: String): PrescriptionDraftLoad

    @POST("prescriptions")
    suspend fun createDraft(@Body body: SaveDraftBody): PrescriptionDraft

    @PUT("prescriptions/{id}")
    suspend fun updateDraft(@Path("id") id: String, @Body body: SaveDraftBody): PrescriptionDraft

    @POST("prescriptions/{id}/issue")
    suspend fun issueDraft(@Path("id") id: String, @Body body: IssueBody): IssueResult
```

- [ ] **Step 2: Confirm `PUT` is imported**

`DoctorApi.kt` already imports `retrofit2.http.PATCH`, `POST`, `GET`, etc (check the import block at the top). Add `import retrofit2.http.PUT` if it's not already present — grep first:
```bash
grep -n "^import retrofit2.http" "android/connected-care/core/data/src/main/java/health/connectedcare/nativeapp/data/doctor/DoctorApi.kt"
```
If `retrofit2.http.PUT` is missing from the list, add it alongside the other `retrofit2.http.*` imports.

- [ ] **Step 3: Compile check**

```bash
cd "android/connected-care" && export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" && ./gradlew :core:data:compileDebugKotlin
```
Expected: `BUILD SUCCESSFUL`.

---

### Task 3: Update `DoctorRepository.kt`

**Files:**
- Modify: `android/connected-care/core/data/src/main/java/health/connectedcare/nativeapp/data/doctor/DoctorRepository.kt:31`

- [ ] **Step 1: Replace the `issuePrescription` repository method**

Find:
```kotlin
    suspend fun issuePrescription(body: IssuePrescriptionBody): ApiResult<IssuedPrescription> = apiCall { api.issuePrescription(body) }
```

Replace with:
```kotlin
    suspend fun fetchPrescriptionDraft(patientId: String): ApiResult<PrescriptionDraftLoad> = apiCall { api.fetchDraft(patientId) }
    suspend fun createPrescriptionDraft(body: SaveDraftBody): ApiResult<PrescriptionDraft> = apiCall { api.createDraft(body) }
    suspend fun updatePrescriptionDraft(id: String, body: SaveDraftBody): ApiResult<PrescriptionDraft> = apiCall { api.updateDraft(id, body) }
    suspend fun issuePrescription(id: String, body: IssueBody): ApiResult<IssueResult> = apiCall { api.issueDraft(id, body) }
```

- [ ] **Step 2: Compile check**

```bash
cd "android/connected-care" && export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" && ./gradlew :core:data:compileDebugKotlin
```
Expected: `BUILD SUCCESSFUL`.

- [ ] **Step 3: Commit**

```bash
cd "android/connected-care" && git add core/data/src/main/java/health/connectedcare/nativeapp/data/doctor/DoctorDtos.kt core/data/src/main/java/health/connectedcare/nativeapp/data/doctor/DoctorApi.kt core/data/src/main/java/health/connectedcare/nativeapp/data/doctor/DoctorRepository.kt
git commit -m "fix(android): wire real draft-save + issue prescription endpoints

Native app previously only ever called POST /prescriptions (create
draft) and never POST /prescriptions/:id/issue, so prescriptions
issued from the app never actually sent SMS or notified the patient.
Adds the real three-endpoint flow (create/update draft, then issue)
plus the timing field PrescriptionLine was missing entirely."
```

---

### Task 4: `MedicineDefaultsStore` — remembered per-medicine dose/timing/duration

**Files:**
- Create: `android/connected-care/app/src/main/java/health/connectedcare/nativeapp/doctor/MedicineDefaultsStore.kt`

- [ ] **Step 1: Write the file**

```kotlin
package health.connectedcare.nativeapp.doctor

import android.content.Context
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

const val DEFAULT_DOSE = "1+0+0"
const val DEFAULT_TIMING = "After meal"
const val DEFAULT_DURATION = "30 days"

val TIMING_OPTIONS = listOf("After meal", "Before meal", "With meal", "Empty stomach", "At bedtime", "As needed")

val COMMON_ADVICE = listOf(
    "Low-salt diet (<5g/day)",
    "Brisk walk 30 min/day",
    "Home BP monitoring twice daily",
    "Sugar-free diet",
    "Plenty of fluids",
    "Avoid smoking and alcohol",
)

@Serializable
data class MedicineDefaults(val dose: String, val timing: String, val duration: String)

private val CLASS_DEFAULTS: Map<String, MedicineDefaults> = mapOf(
    "antibiotic" to MedicineDefaults("1+0+1", "After meal", "7 days"),
    "analgesic" to MedicineDefaults("1+0+0", "After meal", "5 days"),
    "antipyretic" to MedicineDefaults("1+0+0", "After meal", "3 days"),
    "antihistamine" to MedicineDefaults("0+0+1", "At bedtime", "7 days"),
    "antacid" to MedicineDefaults("1+0+1", "Before meal", "14 days"),
    "antihypertensive" to MedicineDefaults("1+0+0", "Empty stomach", "30 days"),
    "antidiabetic" to MedicineDefaults("1+0+0", "Before meal", "30 days"),
)

private fun inferClassDefaults(drugClass: String?): MedicineDefaults? {
    if (drugClass.isNullOrBlank()) return null
    val key = drugClass.lowercase()
    return CLASS_DEFAULTS.entries.firstOrNull { key.contains(it.key) }?.value
}

/**
 * Remembers dose/timing/duration per medicine name on this device. Web keys this
 * per-doctor-user-id in localStorage; this store is device-wide (no per-doctor
 * keying) since a doctor's phone is realistically single-user — a deliberate
 * scope-down documented in docs/superpowers/specs/2026-07-05-doctor-prescribe-parity-design.md.
 */
class MedicineDefaultsStore(context: Context) {
    private val prefs = context.getSharedPreferences("medicine_defaults", Context.MODE_PRIVATE)
    private val json = Json { ignoreUnknownKeys = true }

    private fun key(name: String) = name.trim().lowercase()

    fun get(name: String, drugClass: String? = null): MedicineDefaults {
        val raw = prefs.getString(key(name), null)
        if (raw != null) {
            runCatching { json.decodeFromString<MedicineDefaults>(raw) }.getOrNull()?.let { return it }
        }
        return inferClassDefaults(drugClass) ?: MedicineDefaults(DEFAULT_DOSE, DEFAULT_TIMING, DEFAULT_DURATION)
    }

    fun save(name: String, defaults: MedicineDefaults) {
        if (name.isBlank()) return
        prefs.edit().putString(key(name), json.encodeToString(defaults)).apply()
    }
}
```

- [ ] **Step 2: Compile check**

```bash
cd "android/connected-care" && export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" && ./gradlew :app:compileDebugKotlin
```
Expected: `BUILD SUCCESSFUL`.

---

### Task 5: `PrescriptionRules` — drug interaction warnings

**Files:**
- Create: `android/connected-care/app/src/main/java/health/connectedcare/nativeapp/doctor/PrescriptionRules.kt`

- [ ] **Step 1: Write the file**

Direct port of `frontend/apps/web/src/lib/drug-interactions.ts`:

```kotlin
package health.connectedcare.nativeapp.doctor

private val NSAID_RE = Regex("nsaid|ibuprofen|diclofenac|aceclofenac|naproxen|ketorolac|piroxicam|indomethacin", RegexOption.IGNORE_CASE)
private val ANTICOAG_RE = Regex("warfarin|heparin|rivaroxaban|apixaban|clopidogrel|dabigatran", RegexOption.IGNORE_CASE)
private val ACE_INHIB_RE = Regex("ace inhibitor|enalapril|lisinopril|ramipril|captopril", RegexOption.IGNORE_CASE)
private val POTASSIUM_RE = Regex("potassium|spironolactone|amiloride|triamterene", RegexOption.IGNORE_CASE)

/** Minimal shape [computeInteractionWarnings] needs from a medicine line. */
data class MedForInteraction(val name: String, val generic: String, val drugClass: String? = null)

private fun classText(m: MedForInteraction) = "${m.generic} ${m.drugClass.orEmpty()} ${m.name}"

/** Rule-based interaction hints for the prescription editor (not a full DDI engine). */
fun computeInteractionWarnings(meds: List<MedForInteraction>): List<String> {
    if (meds.size < 2) return emptyList()
    val warnings = mutableListOf<String>()
    val genericRoots = mutableMapOf<String, String>()

    for (m in meds) {
        val g = m.generic.lowercase().trim()
        if (g.isBlank() || g == "—" || g.contains("custom")) continue
        val root = g.split(Regex("\\s+")).firstOrNull() ?: continue
        val existing = genericRoots[root]
        if (existing != null) {
            warnings += "Duplicate generic \"$root\" ($existing and ${m.name})"
        } else {
            genericRoots[root] = m.name
        }
    }

    val nsaids = meds.filter { NSAID_RE.containsMatchIn(classText(it)) }
    if (nsaids.size >= 2) warnings += "Multiple NSAID-class medicines — increased GI bleed risk"

    val hasAnticoag = meds.any { ANTICOAG_RE.containsMatchIn(classText(it)) }
    if (hasAnticoag && nsaids.isNotEmpty()) warnings += "NSAID with anticoagulant — elevated bleeding risk"

    val aceInhibitors = meds.filter { ACE_INHIB_RE.containsMatchIn(classText(it)) }
    val potassiumMeds = meds.filter { POTASSIUM_RE.containsMatchIn(classText(it)) }
    if (aceInhibitors.isNotEmpty() && potassiumMeds.isNotEmpty()) {
        warnings += "ACE inhibitor with potassium-affecting drug — monitor serum potassium"
    }

    return warnings.distinct()
}
```

- [ ] **Step 2: Compile check**

```bash
cd "android/connected-care" && export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" && ./gradlew :app:compileDebugKotlin
```
Expected: `BUILD SUCCESSFUL`.

- [ ] **Step 3: Commit**

```bash
cd "android/connected-care" && git add app/src/main/java/health/connectedcare/nativeapp/doctor/MedicineDefaultsStore.kt app/src/main/java/health/connectedcare/nativeapp/doctor/PrescriptionRules.kt
git commit -m "feat(android): medicine-defaults store + drug interaction rules

Direct ports of the web app's prescription-options/medicine-defaults
(localStorage -> SharedPreferences, device-wide instead of per-doctor)
and drug-interactions.ts rule set. No backend or UI wiring yet."
```

---

### Task 6: Rewrite `PrescribeViewModel`

**Files:**
- Modify: `android/connected-care/app/src/main/java/health/connectedcare/nativeapp/doctor/DoctorViewModels.kt:259-309`

- [ ] **Step 1: Replace `PrescribeUiState` and `PrescribeViewModel` in full**

Replace lines 259-309 (from `data class PrescribeUiState(` through the closing `}` of `PrescribeViewModel`) with:

```kotlin
data class MedLine(
    val id: String,
    val name: String,
    val generic: String,
    val dose: String,
    val timing: String,
    val duration: String,
    val custom: Boolean = false,
    val drugClass: String? = null,
)

data class PrescribeUiState(
    val loading: Boolean = false,
    val dx: String = "",
    val intakeDiagnosis: String? = null,
    val drugQuery: String = "",
    val results: List<Drug> = emptyList(),
    val customOpen: Boolean = false,
    val lines: List<MedLine> = emptyList(),
    val advice: List<String> = emptyList(),
    val adviceDraft: String = "",
    val clinicalNote: String = "",
    val allergies: List<String> = emptyList(),
    val interactionWarnings: List<String> = emptyList(),
    val pendingAllergyMed: Triple<String, String, String?>? = null, // brand, generic, drugClass
    val draftId: String? = null,
    val saving: Boolean = false,
    val lastSavedAt: String? = null,
    val showIssueConfirm: Boolean = false,
    val issuing: Boolean = false,
    val issuedShareUrl: String? = null,
    val issuedPhone: String? = null,
    val issuedPortalRegistered: Boolean = false,
    val error: String? = null,
)

class PrescribeViewModel(
    private val repo: DoctorRepository,
    private val defaultsStore: MedicineDefaultsStore,
) : ViewModel() {
    private val _state = MutableStateFlow(PrescribeUiState())
    val state: StateFlow<PrescribeUiState> = _state.asStateFlow()
    private var searchJob: Job? = null
    private var autosaveJob: Job? = null

    fun load(patientId: String) {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            (repo.patient(patientId) as? ApiResult.Success)?.let {
                _state.value = _state.value.copy(allergies = it.data.allergies)
            }
            when (val r = repo.fetchPrescriptionDraft(patientId)) {
                is ApiResult.Success -> {
                    val draft = r.data.draft
                    val intakeDx = r.data.queueInitialDiagnosis?.trim().orEmpty()
                    if (draft != null) {
                        _state.value = _state.value.copy(
                            loading = false,
                            draftId = draft.id,
                            dx = draft.dx?.ifBlank { intakeDx } ?: intakeDx,
                            intakeDiagnosis = intakeDx.ifBlank { null },
                            advice = draft.advice,
                            clinicalNote = draft.clinicalNote.orEmpty(),
                            lines = draft.lines.map { l ->
                                MedLine(
                                    id = "${draft.id}-${l.name}-${l.dose}",
                                    name = l.name,
                                    generic = l.generic ?: "—",
                                    dose = l.dose ?: DEFAULT_DOSE,
                                    timing = l.timing ?: DEFAULT_TIMING,
                                    duration = l.duration ?: DEFAULT_DURATION,
                                )
                            },
                        )
                    } else {
                        _state.value = _state.value.copy(
                            loading = false,
                            dx = intakeDx,
                            intakeDiagnosis = intakeDx.ifBlank { null },
                        )
                    }
                }
                is ApiResult.Error -> _state.value = _state.value.copy(loading = false, error = r.message)
            }
        }
    }

    private fun recomputeInteractions() {
        val forRules = _state.value.lines.map { MedForInteraction(it.name, it.generic, it.drugClass) }
        _state.value = _state.value.copy(interactionWarnings = computeInteractionWarnings(forRules))
    }

    fun setDx(v: String) { _state.value = _state.value.copy(dx = v); scheduleAutosave() }

    fun searchDrugs(q: String) {
        _state.value = _state.value.copy(drugQuery = q)
        searchJob?.cancel()
        if (q.isBlank()) { _state.value = _state.value.copy(results = emptyList()); return }
        searchJob = viewModelScope.launch {
            delay(200)
            (repo.drugs(q) as? ApiResult.Success)?.let { _state.value = _state.value.copy(results = it.data) }
        }
    }

    private fun allergyConflict(brand: String, generic: String): String? {
        val hay = "$brand $generic".lowercase()
        return _state.value.allergies.firstOrNull { it.isNotBlank() && hay.contains(it.lowercase()) }
    }

    private fun reallyAddMedicine(brand: String, generic: String, custom: Boolean, drugClass: String?) {
        val defaults = defaultsStore.get(brand, drugClass)
        val line = MedLine(
            id = "${System.currentTimeMillis()}-$brand",
            name = brand,
            generic = generic.ifBlank { "—" },
            dose = defaults.dose,
            timing = defaults.timing,
            duration = defaults.duration,
            custom = custom,
            drugClass = drugClass,
        )
        _state.value = _state.value.copy(
            lines = _state.value.lines + line,
            drugQuery = "",
            results = emptyList(),
            customOpen = false,
        )
        recomputeInteractions()
        scheduleAutosave()
    }

    /** Called from the drug dropdown / custom-medicine form. Routes through an
     * allergy-conflict confirm step instead of adding immediately if the patient
     * is flagged allergic to this drug. */
    fun addMedicine(brand: String, generic: String, custom: Boolean = false, drugClass: String? = null) {
        val conflict = allergyConflict(brand, generic)
        if (conflict != null) {
            _state.value = _state.value.copy(pendingAllergyMed = Triple(brand, generic, drugClass))
        } else {
            reallyAddMedicine(brand, generic, custom, drugClass)
        }
    }

    fun confirmAddDespiteAllergy() {
        val pending = _state.value.pendingAllergyMed ?: return
        _state.value = _state.value.copy(pendingAllergyMed = null)
        reallyAddMedicine(pending.first, pending.second, custom = false, drugClass = pending.third)
    }

    fun cancelAddDespiteAllergy() { _state.value = _state.value.copy(pendingAllergyMed = null) }

    fun setCustomOpen(open: Boolean) { _state.value = _state.value.copy(customOpen = open) }

    fun updateMedField(id: String, field: String, value: String) {
        _state.value = _state.value.copy(
            lines = _state.value.lines.map { line ->
                if (line.id != id) return@map line
                val next = when (field) {
                    "dose" -> line.copy(dose = value)
                    "timing" -> line.copy(timing = value)
                    "duration" -> line.copy(duration = value)
                    else -> line
                }
                defaultsStore.save(next.name, MedicineDefaults(next.dose, next.timing, next.duration))
                next
            },
        )
        scheduleAutosave()
    }

    fun removeLine(id: String) {
        _state.value = _state.value.copy(lines = _state.value.lines.filterNot { it.id == id })
        recomputeInteractions()
        scheduleAutosave()
    }

    fun addAdviceLine(text: String? = null) {
        val t = (text ?: _state.value.adviceDraft).trim()
        if (t.isBlank()) return
        if (_state.value.advice.contains(t)) { if (text == null) _state.value = _state.value.copy(adviceDraft = ""); return }
        _state.value = _state.value.copy(
            advice = _state.value.advice + t,
            adviceDraft = if (text == null) "" else _state.value.adviceDraft,
        )
        scheduleAutosave()
    }

    fun setAdviceDraft(v: String) { _state.value = _state.value.copy(adviceDraft = v) }

    fun removeAdvice(index: Int) {
        _state.value = _state.value.copy(advice = _state.value.advice.filterIndexed { i, _ -> i != index })
        scheduleAutosave()
    }

    fun setClinicalNote(v: String) { _state.value = _state.value.copy(clinicalNote = v); scheduleAutosave() }

    private fun scheduleAutosave() {
        autosaveJob?.cancel()
        autosaveJob = viewModelScope.launch {
            delay(2500)
            persistDraft(patientId = null)
        }
    }

    private fun toSaveDraftBody(patientId: String?): SaveDraftBody = SaveDraftBody(
        patientId = patientId,
        dx = _state.value.dx,
        advice = _state.value.advice,
        clinicalNote = _state.value.clinicalNote.ifBlank { null },
        lines = _state.value.lines.map { PrescriptionLine(it.name, it.generic, it.dose, it.timing, it.duration) },
    )

    /** [patientId] is required only the first time (draft creation); pass null for
     * routine autosave once a draftId exists. */
    private suspend fun persistDraft(patientId: String?): String? {
        val id = _state.value.draftId
        _state.value = _state.value.copy(saving = true)
        val result = if (id == null) {
            repo.createPrescriptionDraft(toSaveDraftBody(patientId))
        } else {
            repo.updatePrescriptionDraft(id, toSaveDraftBody(null))
        }
        return when (result) {
            is ApiResult.Success -> {
                _state.value = _state.value.copy(saving = false, draftId = result.data.id, lastSavedAt = nowHHmm())
                result.data.id
            }
            is ApiResult.Error -> {
                _state.value = _state.value.copy(saving = false) // silent auto-save, matches web
                null
            }
        }
    }

    fun saveDraftNow(patientId: String) {
        viewModelScope.launch { persistDraft(patientId) }
    }

    fun requestIssue() {
        if (_state.value.lines.isEmpty()) {
            _state.value = _state.value.copy(error = "Add at least one medicine before issuing")
            return
        }
        _state.value = _state.value.copy(showIssueConfirm = true)
    }

    fun cancelIssue() { _state.value = _state.value.copy(showIssueConfirm = false) }

    fun confirmIssue(patientId: String) {
        _state.value = _state.value.copy(issuing = true, showIssueConfirm = false, error = null)
        viewModelScope.launch {
            val id = persistDraft(patientId) ?: _state.value.draftId
            if (id == null) {
                _state.value = _state.value.copy(issuing = false, error = "Could not save prescription draft")
                return@launch
            }
            val body = IssueBody(
                clinicalNote = _state.value.clinicalNote.ifBlank { null },
                advice = _state.value.advice,
                dx = _state.value.dx,
            )
            when (val r = repo.issuePrescription(id, body)) {
                is ApiResult.Success -> _state.value = _state.value.copy(
                    issuing = false,
                    issuedShareUrl = r.data.shareUrl,
                    issuedPhone = r.data.sms.phone,
                    issuedPortalRegistered = r.data.portal.registered,
                )
                is ApiResult.Error -> _state.value = _state.value.copy(issuing = false, error = r.message)
            }
        }
    }
}

private fun nowHHmm(): String {
    val cal = java.util.Calendar.getInstance()
    return "%02d:%02d".format(cal.get(java.util.Calendar.HOUR_OF_DAY), cal.get(java.util.Calendar.MINUTE))
}
```

- [ ] **Step 2: Compile check**

```bash
cd "android/connected-care" && export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" && ./gradlew :app:compileDebugKotlin
```
Expected: this will FAIL at this point because `DoctorScreens.kt`'s `DoctorPrescribeScreen` and `DoctorPortal.kt`'s `rememberVm { PrescribeViewModel(repo) }` call site still reference the old constructor/state shape — that's expected and fixed within Task 7. Confirm the errors are all in `DoctorScreens.kt` / `DoctorPortal.kt`, not in `DoctorViewModels.kt` itself (a `DoctorViewModels.kt`-internal error means Step 1 has a typo — fix before continuing).

---

### Task 7: Rewrite `DoctorPrescribeScreen`

**Files:**
- Modify: `android/connected-care/app/src/main/java/health/connectedcare/nativeapp/doctor/DoctorScreens.kt:277-320` (the existing `DoctorPrescribeScreen` composable)

- [ ] **Step 1: Replace the whole `DoctorPrescribeScreen` composable**

Replace the existing function (starting at `@Composable\nfun DoctorPrescribeScreen(vm: PrescribeViewModel, patientId: String, onDone: () -> Unit) {` through its matching closing `}`) with:

```kotlin
@Composable
fun DoctorPrescribeScreen(vm: PrescribeViewModel, patientId: String, onDone: () -> Unit) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(patientId) { vm.load(patientId) }

    ui.pendingAllergyMed?.let { (brand, _, _) ->
        AlertDialog(
            onDismissRequest = { vm.cancelAddDespiteAllergy() },
            title = { Text("Allergy warning") },
            text = { Text("Patient is allergic to a match for \"$brand\". Add anyway?") },
            confirmButton = { Button(onClick = { vm.confirmAddDespiteAllergy() }) { Text("Add anyway") } },
            dismissButton = { TextButton(onClick = { vm.cancelAddDespiteAllergy() }) { Text("Cancel") } },
        )
    }

    if (ui.showIssueConfirm) {
        AlertDialog(
            onDismissRequest = { vm.cancelIssue() },
            title = { Text("Issue prescription?") },
            text = { Text("This sends an SMS to the patient with the prescription link and cannot be undone.") },
            confirmButton = { Button(onClick = { vm.confirmIssue(patientId) }) { Text("Issue") } },
            dismissButton = { TextButton(onClick = { vm.cancelIssue() }) { Text("Cancel") } },
        )
    }

    if (ui.issuedShareUrl != null || ui.issuedPhone != null) {
        Column(Modifier.fillMaxSize().padding(24.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
            Text("Prescription issued", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
            val phone = ui.issuedPhone
            val note = if (ui.issuedPortalRegistered) "Available in patient portal." else "Patient will use the SMS link."
            Text(
                if (phone != null) "SMS sent to +88 $phone. $note" else note,
                color = CcColor.TextSecondary,
                modifier = Modifier.padding(top = 8.dp),
                textAlign = TextAlign.Center,
            )
            Button(onClick = onDone, modifier = Modifier.padding(top = 20.dp)) { Text("Done") }
        }
        return
    }

    if (ui.loading) {
        Box(Modifier.fillMaxSize(), Alignment.Center) { CircularProgressIndicator() }
        return
    }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp)) {
        // 1. Diagnosis
        Text("1 · Diagnosis", fontWeight = FontWeight.SemiBold, fontSize = 16.sp, color = MaterialTheme.colorScheme.primary)
        OutlinedTextField(
            ui.dx, { vm.setDx(it) },
            modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
            placeholder = { Text("Enter diagnosis…") },
            minLines = 2,
        )
        if (ui.intakeDiagnosis != null) {
            Text(
                "Pre-filled from assistant intake — edit, add, or clear before issuing.",
                color = CcColor.TextSecondary, fontSize = 12.sp, modifier = Modifier.padding(top = 4.dp),
            )
        }

        // 2. Medicines
        Text("2 · Medicines (${ui.lines.size})", fontWeight = FontWeight.SemiBold, fontSize = 16.sp, color = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(top = 20.dp))
        if (ui.interactionWarnings.isNotEmpty()) {
            CcCard(Modifier.fillMaxWidth().padding(top = 8.dp)) {
                Column {
                    Text("Interaction warnings", fontWeight = FontWeight.SemiBold, color = CcColor.ErrorRed)
                    ui.interactionWarnings.forEach { Text("• $it", fontSize = 13.sp, modifier = Modifier.padding(top = 2.dp)) }
                }
            }
        }
        OutlinedTextField(
            ui.drugQuery, { vm.searchDrugs(it) },
            modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
            label = { Text("Search drug by brand or generic") },
            singleLine = true,
        )
        if (ui.drugQuery.trim().length >= 2) {
            if (ui.results.isEmpty()) {
                CcCard(Modifier.fillMaxWidth().padding(top = 4.dp).clickable { vm.setCustomOpen(true) }) {
                    Column {
                        Text("+ Add \"${ui.drugQuery.trim()}\" as custom medicine", fontWeight = FontWeight.Medium)
                        Text("Not in database — you can still prescribe it", color = CcColor.TextSecondary, fontSize = 12.sp)
                    }
                }
            } else {
                ui.results.take(8).forEach { drug ->
                    CcCard(
                        Modifier.fillMaxWidth().padding(top = 4.dp)
                            .clickable { vm.addMedicine(drug.name, listOfNotNull(drug.generic, drug.strength).joinToString(" ").trim(), false, null) },
                    ) {
                        Column {
                            Text("${drug.name} ${drug.strength.orEmpty()}".trim(), fontWeight = FontWeight.Medium)
                            Text(
                                listOfNotNull(drug.generic, drug.manufacturer).joinToString(" · "),
                                color = CcColor.TextSecondary, fontSize = 12.sp,
                            )
                        }
                    }
                }
            }
        }
        OutlinedButton(onClick = { vm.setCustomOpen(!ui.customOpen) }, modifier = Modifier.padding(top = 8.dp)) {
            Text("+ Custom medicine (not in database)")
        }
        if (ui.customOpen) {
            var customName by remember { mutableStateOf("") }
            var customGeneric by remember { mutableStateOf("") }
            CcCard(Modifier.fillMaxWidth().padding(top = 8.dp)) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(customName, { customName = it }, label = { Text("Brand / medicine name") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    OutlinedTextField(customGeneric, { customGeneric = it }, label = { Text("Generic / notes (optional)") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    Button(onClick = {
                        val name = customName.trim().ifBlank { ui.drugQuery.trim() }
                        if (name.isNotBlank()) vm.addMedicine(name, customGeneric.trim().ifBlank { "Custom / not in formulary" }, true, null)
                    }) { Text("Add to prescription") }
                }
            }
        }
        ui.lines.forEach { line ->
            CcCard(Modifier.fillMaxWidth().padding(top = 8.dp)) {
                Column {
                    Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
                        Column {
                            Text(line.name + if (line.custom) " (custom)" else "", fontWeight = FontWeight.SemiBold)
                            Text(line.generic, color = CcColor.TextSecondary, fontSize = 12.sp)
                        }
                        TextButton(onClick = { vm.removeLine(line.id) }) { Text("Remove") }
                    }
                    Row(Modifier.fillMaxWidth().padding(top = 8.dp), Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(line.dose, { vm.updateMedField(line.id, "dose", it) }, label = { Text("Dose") }, modifier = Modifier.weight(1f), singleLine = true)
                        OutlinedTextField(line.timing, { vm.updateMedField(line.id, "timing", it) }, label = { Text("Timing") }, modifier = Modifier.weight(1f), singleLine = true)
                        OutlinedTextField(line.duration, { vm.updateMedField(line.id, "duration", it) }, label = { Text("Duration") }, modifier = Modifier.weight(1f), singleLine = true)
                    }
                }
            }
        }

        // 3. Advice
        Text("3 · Advice", fontWeight = FontWeight.SemiBold, fontSize = 16.sp, color = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(top = 20.dp))
        if (ui.advice.isNotEmpty()) {
            Row(Modifier.fillMaxWidth().padding(top = 8.dp), Arrangement.spacedBy(6.dp)) {
                ui.advice.forEachIndexed { i, a ->
                    CcStatusPill(text = "$a  ×", color = CcColor.Blue, modifier = Modifier.clickable { vm.removeAdvice(i) })
                }
            }
        }
        Row(Modifier.fillMaxWidth().padding(top = 8.dp), Arrangement.spacedBy(6.dp)) {
            COMMON_ADVICE.filterNot { ui.advice.contains(it) }.take(3).forEach { text ->
                OutlinedButton(onClick = { vm.addAdviceLine(text) }) { Text(text, fontSize = 11.sp) }
            }
        }
        Row(Modifier.fillMaxWidth().padding(top = 8.dp), Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(ui.adviceDraft, { vm.setAdviceDraft(it) }, label = { Text("Add advice line") }, modifier = Modifier.weight(1f), singleLine = true)
            TextButton(onClick = { vm.addAdviceLine() }) { Text("Add") }
        }

        // 4. Clinical note
        Text("4 · Clinical note", fontWeight = FontWeight.SemiBold, fontSize = 16.sp, color = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(top = 20.dp))
        OutlinedTextField(
            ui.clinicalNote, { vm.setClinicalNote(it) },
            modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
            placeholder = { Text("Assessment, plan, follow-up instructions…") },
            minLines = 2,
        )

        ui.error?.let { Text(it, color = CcColor.ErrorRed, modifier = Modifier.padding(top = 12.dp)) }

        Row(Modifier.fillMaxWidth().padding(top = 16.dp), Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { vm.saveDraftNow(patientId) }, enabled = !ui.saving, modifier = Modifier.weight(1f)) {
                Text(if (ui.saving) "Saving…" else "Save draft")
            }
            Button(onClick = { vm.requestIssue() }, enabled = !ui.issuing, modifier = Modifier.weight(1f)) {
                Text(if (ui.issuing) "Issuing…" else "Issue prescription")
            }
        }
        Text(
            ui.lastSavedAt?.let { "Saved $it" } ?: "Draft auto-saves",
            color = CcColor.TextSecondary, fontSize = 11.sp, modifier = Modifier.padding(top = 6.dp),
        )
        Spacer(Modifier.height(24.dp))
    }
}
```

- [ ] **Step 2: Update the call site in `DoctorPortal.kt`**

The `rememberVm { PrescribeViewModel(repo) }` call at `android/connected-care/app/src/main/java/health/connectedcare/nativeapp/doctor/DoctorPortal.kt` (inside the `PRESCRIBE` composable route) needs the new second constructor argument. Find:
```kotlin
                composable(DoctorRoutes.PRESCRIBE) { entry ->
                    val id = entry.arguments?.getString("id").orEmpty()
                    DoctorPrescribeScreen(
                        vm = rememberVm { PrescribeViewModel(repo) },
```
Replace with:
```kotlin
                composable(DoctorRoutes.PRESCRIBE) { entry ->
                    val id = entry.arguments?.getString("id").orEmpty()
                    val context = androidx.compose.ui.platform.LocalContext.current
                    DoctorPrescribeScreen(
                        vm = rememberVm { PrescribeViewModel(repo, MedicineDefaultsStore(context)) },
```
(Leave the remaining `patientId = id, onDone = { ... }` lines as they are.)

- [ ] **Step 3: Compile check**

```bash
cd "android/connected-care" && export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" && ./gradlew :app:compileDebugKotlin
```
Expected: `BUILD SUCCESSFUL`. The advice chips use a plain `Row`, not `FlowRow`, specifically to avoid needing an `ExperimentalLayoutApi` opt-in — if the diff matches Step 1 exactly this should compile clean.

- [ ] **Step 4: Commit**

```bash
cd "android/connected-care" && git add app/src/main/java/health/connectedcare/nativeapp/doctor/DoctorViewModels.kt app/src/main/java/health/connectedcare/nativeapp/doctor/DoctorScreens.kt app/src/main/java/health/connectedcare/nativeapp/doctor/DoctorPortal.kt
git commit -m "feat(android): Doctor Prescribe compose parity with web

Diagnosis/medicines/advice/clinical-note sections matching the web
app's PrescriptionPage.tsx: medicine timing field (was entirely
missing), allergy-conflict confirm before adding a drug, drug
interaction warnings, advice quick-add + custom tags, draft auto-save
every 2.5s, explicit confirm dialog before issuing (previously none),
and a real issue call via the fixed draft/issue endpoint split from
the prior commit. PDF preview + print are explicitly out of scope
per docs/superpowers/specs/2026-07-05-doctor-prescribe-parity-design.md."
```

---

### Task 8: Build, install, and verify live on the emulator

**Files:** none (verification only)

- [ ] **Step 1: Full assemble**

```bash
cd "android/connected-care" && export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" && ./gradlew :app:assembleDebug
```
Expected: `BUILD SUCCESSFUL`.

- [ ] **Step 2: Fresh install on the running emulator**

```bash
export ANDROID_SDK="/Users/m3air/Library/Android/sdk"; ADB="$ANDROID_SDK/platform-tools/adb"
$ADB install -r "android/connected-care/app/build/outputs/apk/debug/app-debug.apk"
$ADB shell am force-stop health.connectedcare.nativeapp
$ADB shell am start -n health.connectedcare.nativeapp/.MainActivity
```

- [ ] **Step 3: Log in as the doctor and open Prescribe for an existing patient**

Use the seeded doctor credentials already used earlier in this project (phone `01711042309`, password `demo1234`). Navigate Patients tab (bottom nav, already shipped) → tap a patient → Prescribe. `uiautomator dump`/screenshot to confirm the four numbered sections render, the intake-diagnosis hint appears if applicable, and no crash occurs.

- [ ] **Step 4: Exercise the flow end to end**

Add a drug via search, confirm the dose/timing/duration fields are all present and editable. Add advice via a suggestion chip and via the custom input + Add button. Type a clinical note. Wait ~3 seconds and confirm the bottom status line changes from "Draft auto-saves" to "Saved HH:MM". Tap "Issue prescription", confirm the confirmation dialog appears, confirm it, and verify the success screen shows real SMS-phone text (not a generic placeholder).

- [ ] **Step 5: Verify the issue endpoint actually fired**

From the Backend Admin portal (already has a Prescriptions screen per prior work), or via `GET /prescriptions/:id` if convenient, confirm the just-issued prescription's `status` is `issued` (not `draft`) and it has a `shareToken`/`shareUrl` — this is the direct proof the original bug (draft-only, never-issued) is fixed.

---

### Task 9: Update memory

**Files:**
- Modify: `/Users/m3air/.claude/projects/-Users-m3air-Downloads-Cursor-Doctors-Chamber/memory/project_native_feature_gaps.md`

- [ ] **Step 1: Add a dated entry**

Append a short section documenting: the draft-vs-issue bug found and fixed, the new DTOs/endpoints wired, and that PDF preview/print remain explicitly out of scope. Follow the existing file's structure (dated bullet entries with file/commit references), same as prior entries in that file.
