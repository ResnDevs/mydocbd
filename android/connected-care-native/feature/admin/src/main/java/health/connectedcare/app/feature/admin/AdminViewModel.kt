package health.connectedcare.app.feature.admin

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import health.connectedcare.app.common.Async
import health.connectedcare.app.data.admin.AdminRepository
import health.connectedcare.app.data.auth.AuthRepository
import health.connectedcare.app.model.AdminAnalytics
import health.connectedcare.app.model.AdminChamber
import health.connectedcare.app.model.AdminDashboard
import health.connectedcare.app.model.AdminDoctor
import health.connectedcare.app.model.AdminBillingStatus
import health.connectedcare.app.model.AdminPrescription
import health.connectedcare.app.model.AuditEntry
import health.connectedcare.app.model.BloodDonorAdmin
import health.connectedcare.app.model.BloodRequest
import health.connectedcare.app.model.Drug
import health.connectedcare.app.model.DoctorAppointment
import health.connectedcare.app.model.MessageThread
import health.connectedcare.app.model.PatientListItem
import health.connectedcare.app.model.Payment
import health.connectedcare.app.model.StaffMember
import health.connectedcare.app.network.ApiResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class AdminViewModel @Inject constructor(
    private val repo: AdminRepository,
    private val authRepo: AuthRepository,
) : ViewModel() {

    private val _dashboard = MutableStateFlow<Async<AdminDashboard>>(Async.Loading)
    val dashboard: StateFlow<Async<AdminDashboard>> = _dashboard.asStateFlow()

    private val _analytics = MutableStateFlow<Async<AdminAnalytics>>(Async.Loading)
    val analytics: StateFlow<Async<AdminAnalytics>> = _analytics.asStateFlow()

    private val _patients = MutableStateFlow<Async<List<PatientListItem>>>(Async.Loading)
    val patients: StateFlow<Async<List<PatientListItem>>> = _patients.asStateFlow()

    private val _doctors = MutableStateFlow<Async<List<AdminDoctor>>>(Async.Loading)
    val doctors: StateFlow<Async<List<AdminDoctor>>> = _doctors.asStateFlow()

    private val _appointments = MutableStateFlow<Async<List<DoctorAppointment>>>(Async.Loading)
    val appointments: StateFlow<Async<List<DoctorAppointment>>> = _appointments.asStateFlow()

    private val _staff = MutableStateFlow<Async<List<StaffMember>>>(Async.Loading)
    val staff: StateFlow<Async<List<StaffMember>>> = _staff.asStateFlow()

    private val _chambers = MutableStateFlow<Async<List<AdminChamber>>>(Async.Loading)
    val chambers: StateFlow<Async<List<AdminChamber>>> = _chambers.asStateFlow()

    private val _drugs = MutableStateFlow<Async<List<Drug>>>(Async.Loading)
    val drugs: StateFlow<Async<List<Drug>>> = _drugs.asStateFlow()

    private val _payments = MutableStateFlow<Async<List<Payment>>>(Async.Loading)
    val payments: StateFlow<Async<List<Payment>>> = _payments.asStateFlow()

    private val _audit = MutableStateFlow<Async<List<AuditEntry>>>(Async.Loading)
    val audit: StateFlow<Async<List<AuditEntry>>> = _audit.asStateFlow()

    private val _messages = MutableStateFlow<Async<List<MessageThread>>>(Async.Loading)
    val messages: StateFlow<Async<List<MessageThread>>> = _messages.asStateFlow()

    private val _prescriptions = MutableStateFlow<Async<List<AdminPrescription>>>(Async.Loading)
    val prescriptions: StateFlow<Async<List<AdminPrescription>>> = _prescriptions.asStateFlow()

    private val _loginLogs = MutableStateFlow<Async<List<AuditEntry>>>(Async.Loading)
    val loginLogs: StateFlow<Async<List<AuditEntry>>> = _loginLogs.asStateFlow()

    private val _billingStatus = MutableStateFlow<Async<AdminBillingStatus>>(Async.Loading)
    val billingStatus: StateFlow<Async<AdminBillingStatus>> = _billingStatus.asStateFlow()

    private val _bloodDonors = MutableStateFlow<Async<List<BloodDonorAdmin>>>(Async.Loading)
    val bloodDonors: StateFlow<Async<List<BloodDonorAdmin>>> = _bloodDonors.asStateFlow()

    private val _bloodRequests = MutableStateFlow<Async<List<BloodRequest>>>(Async.Loading)
    val bloodRequests: StateFlow<Async<List<BloodRequest>>> = _bloodRequests.asStateFlow()

    init { refreshAll() }

    fun refreshAll() {
        load(_dashboard) { repo.dashboard() }
        load(_patients) { repo.patients() }
        load(_doctors) { repo.doctors() }
        load(_appointments) { repo.appointments() }
    }

    fun loadAnalytics() { load(_analytics) { repo.analytics() } }
    fun loadStaff() { load(_staff) { repo.staff() } }
    fun loadChambers() { load(_chambers) { repo.chambers() } }
    fun loadDrugs() { load(_drugs) { repo.drugs() } }
    fun loadPayments() { load(_payments) { repo.payments() } }
    fun loadAudit() { load(_audit) { repo.auditLog() } }
    fun loadMessages() { load(_messages) { repo.messages() } }
    fun loadPrescriptions() { load(_prescriptions) { repo.prescriptions() } }
    fun loadLoginLogs() { load(_loginLogs) { repo.adminLoginLogs() } }
    fun loadBillingStatus() { load(_billingStatus) { repo.adminBillingStatus() } }
    fun loadBloodDonors() { load(_bloodDonors) { repo.bloodDonors() } }
    fun loadBloodRequests() { load(_bloodRequests) { repo.bloodRequests() } }

    fun updateBloodRequest(id: String, status: String, onDone: () -> Unit) {
        viewModelScope.launch {
            repo.updateBloodRequest(id, status)
            loadBloodRequests()
            onDone()
        }
    }

    fun changePassword(current: String, new: String, onDone: (String?) -> Unit) {
        viewModelScope.launch { onDone(authRepo.changePassword(current, new)) }
    }

    private fun <T> load(flow: MutableStateFlow<Async<T>>, call: suspend () -> ApiResult<T>) {
        flow.value = Async.Loading
        viewModelScope.launch {
            flow.value = when (val r = call()) {
                is ApiResult.Success -> Async.Success(r.data)
                is ApiResult.Failure -> Async.Failure(r.error.message)
            }
        }
    }
}
