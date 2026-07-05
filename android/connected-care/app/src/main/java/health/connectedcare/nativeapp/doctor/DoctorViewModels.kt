package health.connectedcare.nativeapp.doctor

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import health.connectedcare.nativeapp.data.doctor.Appointment
import health.connectedcare.nativeapp.data.doctor.AppointmentRequest
import health.connectedcare.nativeapp.data.doctor.Chamber
import health.connectedcare.nativeapp.data.doctor.DoctorDashboard
import health.connectedcare.nativeapp.data.doctor.DoctorRepository
import health.connectedcare.nativeapp.data.doctor.Drug
import health.connectedcare.nativeapp.data.doctor.HistoryEvent
import health.connectedcare.nativeapp.data.assistant.NewPatientBody
import health.connectedcare.nativeapp.data.doctor.IssueBody
import health.connectedcare.nativeapp.data.doctor.Patient
import health.connectedcare.nativeapp.data.doctor.PrescriptionLine
import health.connectedcare.nativeapp.data.doctor.QueueState
import health.connectedcare.nativeapp.data.doctor.SaveDraftBody
import health.connectedcare.nativeapp.data.doctor.RecordVitalsBody
import health.connectedcare.nativeapp.data.doctor.VitalsHistory
import health.connectedcare.nativeapp.network.ApiResult
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

// ---------- Dashboard ----------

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
                is ApiResult.Success -> DashboardUiState(data = r.data)
                is ApiResult.Error -> DashboardUiState(error = r.message)
            }
        }
    }
}

// ---------- Queue ----------

data class QueueUiState(
    val loading: Boolean = false,
    val chamberId: String? = null,
    val state: QueueState? = null,
    val error: String? = null,
)

class QueueViewModel(private val repo: DoctorRepository) : ViewModel() {
    private val _state = MutableStateFlow(QueueUiState())
    val state: StateFlow<QueueUiState> = _state.asStateFlow()
    private var pollJob: Job? = null

    /** Resolves the doctor's first chamber, then loads + starts a 5s poll. */
    fun start() {
        if (_state.value.chamberId != null) return
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            when (val c = repo.chambers()) {
                is ApiResult.Success -> {
                    val id = c.data.firstOrNull()?.id
                    if (id == null) {
                        _state.value = QueueUiState(error = "No chamber configured for this doctor.")
                    } else {
                        _state.value = _state.value.copy(chamberId = id)
                        refresh()
                        startPolling()
                    }
                }
                is ApiResult.Error -> _state.value = QueueUiState(error = c.message)
            }
        }
    }

    private fun startPolling() {
        pollJob?.cancel()
        pollJob = viewModelScope.launch {
            while (true) {
                delay(5000)
                refresh()
            }
        }
    }

    fun refresh() {
        val id = _state.value.chamberId ?: return
        viewModelScope.launch {
            when (val r = repo.queueState(id)) {
                is ApiResult.Success -> _state.value = _state.value.copy(loading = false, state = r.data, error = null)
                is ApiResult.Error -> _state.value = _state.value.copy(loading = false, error = r.message)
            }
        }
    }

    fun callNext() = act { repo.callNext(it) }
    fun complete() = act { repo.complete(it) }
    fun skip() = act { repo.skip(it) }

    private fun act(block: suspend (String) -> ApiResult<*>) {
        val id = _state.value.chamberId ?: return
        _state.value = _state.value.copy(loading = true)
        viewModelScope.launch {
            when (val r = block(id)) {
                is ApiResult.Error -> _state.value = _state.value.copy(loading = false, error = r.message)
                else -> refresh()
            }
        }
    }

    override fun onCleared() {
        pollJob?.cancel()
    }
}

// ---------- Patients ----------

data class PatientsUiState(
    val loading: Boolean = false,
    val query: String = "",
    val patients: List<Patient> = emptyList(),
    val page: Int = 1,
    val hasMore: Boolean = false,
    val error: String? = null,
    // Inline "register new patient" (for doctors without an assistant).
    val showRegisterDialog: Boolean = false,
    val registering: Boolean = false,
    val registerError: String? = null,
)

class PatientsViewModel(private val repo: DoctorRepository) : ViewModel() {
    private val _state = MutableStateFlow(PatientsUiState())
    val state: StateFlow<PatientsUiState> = _state.asStateFlow()
    private var searchJob: Job? = null

    fun loadFirst() {
        if (_state.value.patients.isNotEmpty()) return
        loadPage(1)
    }

    private fun loadPage(page: Int) {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            when (val r = repo.patients(page)) {
                is ApiResult.Success -> _state.value = _state.value.copy(
                    loading = false,
                    patients = if (page == 1) r.data.items else _state.value.patients + r.data.items,
                    page = r.data.page,
                    hasMore = r.data.hasMore,
                )
                is ApiResult.Error -> _state.value = _state.value.copy(loading = false, error = r.message)
            }
        }
    }

    fun loadNextPage() {
        if (_state.value.hasMore && !_state.value.loading && _state.value.query.isBlank()) {
            loadPage(_state.value.page + 1)
        }
    }

    fun search(q: String) {
        _state.value = _state.value.copy(query = q)
        searchJob?.cancel()
        if (q.isBlank()) {
            loadPage(1)
            return
        }
        searchJob = viewModelScope.launch {
            delay(250)
            _state.value = _state.value.copy(loading = true, error = null)
            when (val r = repo.searchPatients(q)) {
                is ApiResult.Success -> _state.value = _state.value.copy(loading = false, patients = r.data.items, hasMore = false)
                is ApiResult.Error -> _state.value = _state.value.copy(loading = false, error = r.message)
            }
        }
    }

    fun openRegisterDialog() {
        _state.value = _state.value.copy(showRegisterDialog = true, registerError = null)
    }

    fun closeRegisterDialog() {
        _state.value = _state.value.copy(showRegisterDialog = false, registerError = null)
    }

    /** Doctor without an assistant registers the patient themselves, then jumps straight to prescribing. */
    fun registerPatient(name: String, age: String, sex: String, blood: String, phone: String, onCreated: (String) -> Unit) {
        if (name.isBlank() || age.toIntOrNull() == null || sex.isBlank() || blood.isBlank() || phone.isBlank()) {
            _state.value = _state.value.copy(registerError = "Fill in name, age, sex, blood group and phone")
            return
        }
        _state.value = _state.value.copy(registering = true, registerError = null)
        viewModelScope.launch {
            when (val r = repo.createPatient(NewPatientBody(name = name, age = age.toInt(), sex = sex, blood = blood, phone = phone))) {
                is ApiResult.Success -> {
                    _state.value = _state.value.copy(registering = false, showRegisterDialog = false, patients = listOf(r.data) + _state.value.patients)
                    onCreated(r.data.id)
                }
                is ApiResult.Error -> _state.value = _state.value.copy(registering = false, registerError = r.message)
            }
        }
    }
}

// ---------- Patient detail ----------

data class PatientDetailUiState(
    val loading: Boolean = false,
    val patient: Patient? = null,
    val vitals: VitalsHistory? = null,
    val history: List<HistoryEvent> = emptyList(),
    val error: String? = null,
    val recording: Boolean = false,
)

class PatientDetailViewModel(private val repo: DoctorRepository) : ViewModel() {
    private val _state = MutableStateFlow(PatientDetailUiState())
    val state: StateFlow<PatientDetailUiState> = _state.asStateFlow()

    fun load(id: String) {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            when (val p = repo.patient(id)) {
                is ApiResult.Success -> _state.value = _state.value.copy(loading = false, patient = p.data)
                is ApiResult.Error -> _state.value = _state.value.copy(loading = false, error = p.message)
            }
            (repo.vitalsHistory(id) as? ApiResult.Success)?.let { _state.value = _state.value.copy(vitals = it.data) }
            (repo.patientHistory(id) as? ApiResult.Success)?.let { _state.value = _state.value.copy(history = it.data) }
        }
    }

    fun recordVitals(id: String, body: RecordVitalsBody, onDone: () -> Unit) {
        _state.value = _state.value.copy(recording = true)
        viewModelScope.launch {
            when (repo.recordVitals(id, body)) {
                is ApiResult.Success -> {
                    (repo.vitalsHistory(id) as? ApiResult.Success)?.let { _state.value = _state.value.copy(vitals = it.data) }
                    _state.value = _state.value.copy(recording = false)
                    onDone()
                }
                is ApiResult.Error -> _state.value = _state.value.copy(recording = false)
            }
        }
    }
}

// ---------- Prescribe ----------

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

// ---------- Appointments ----------

data class AppointmentsUiState(
    val loading: Boolean = false,
    val appointments: List<Appointment> = emptyList(),
    val requests: List<AppointmentRequest> = emptyList(),
    val error: String? = null,
)

class AppointmentsViewModel(private val repo: DoctorRepository) : ViewModel() {
    private val _state = MutableStateFlow(AppointmentsUiState())
    val state: StateFlow<AppointmentsUiState> = _state.asStateFlow()

    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            (repo.appointments() as? ApiResult.Success)?.let { _state.value = _state.value.copy(appointments = it.data.items) }
            when (val req = repo.appointmentRequests()) {
                is ApiResult.Success -> _state.value = _state.value.copy(loading = false, requests = req.data)
                is ApiResult.Error -> _state.value = _state.value.copy(loading = false, error = req.message)
            }
        }
    }

    fun approve(id: String) {
        viewModelScope.launch {
            when (repo.approveRequest(id)) {
                is ApiResult.Success -> _state.value = _state.value.copy(
                    requests = _state.value.requests.filterNot { it.id == id },
                )
                is ApiResult.Error -> {}
            }
            load()
        }
    }
}
