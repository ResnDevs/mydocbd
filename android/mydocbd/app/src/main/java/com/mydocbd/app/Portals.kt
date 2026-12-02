package com.mydocbd.app

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Article
import androidx.compose.material.icons.automirrored.filled.Chat
import androidx.compose.material.icons.automirrored.filled.FactCheck
import androidx.compose.material.icons.automirrored.filled.Help
import androidx.compose.material.icons.automirrored.filled.ListAlt
import androidx.compose.material.icons.automirrored.filled.ReceiptLong
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.*
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.vector.ImageVector
import com.mydocbd.data.AppContainer
import com.mydocbd.feature.admin.AdminStaffScreen
import com.mydocbd.feature.admin.BranchesScreen
import com.mydocbd.feature.admin.ChambersScreen
import com.mydocbd.feature.admin.FeatureFlagsScreen
import com.mydocbd.feature.admin.HospitalSettingsScreen
import com.mydocbd.feature.admin.RolesPermissionsScreen
import com.mydocbd.feature.assistant.DeskQueueScreen
import com.mydocbd.feature.assistant.DeskUploadScreen
import com.mydocbd.feature.assistant.RegisterPatient
import com.mydocbd.feature.backend.BackupsScreen
import com.mydocbd.feature.backend.BroadcastScreen
import com.mydocbd.feature.backend.PlatformUsersScreen
import com.mydocbd.feature.doctor.*
import com.mydocbd.feature.lab.LabWorklistScreen
import com.mydocbd.feature.org.AdmissionsScreen
import com.mydocbd.feature.org.HospitalBoardScreen
import com.mydocbd.feature.org.OrgAnnouncementsScreen
import com.mydocbd.feature.org.OrgDoctorsScreen
import com.mydocbd.feature.org.WardsScreen
import com.mydocbd.feature.patient.*
import com.mydocbd.feature.patient.MyAdmissionScreen
import com.mydocbd.model.Portals
import com.mydocbd.navigation.PortalDestination
import com.mydocbd.ui.ListSpec
import com.mydocbd.ui.RemoteListScreen
import com.mydocbd.ui.RemoteObjectScreen

/**
 * Every destination in every portal, mirroring the web's nav section-for-section.
 *
 * Three kinds of entry appear below, and the difference is deliberate:
 *
 *  - a named screen, for anything with an action behind it — the queue, the
 *    prescription pad, result verification, uploads, broadcasts;
 *  - [list], a live list read straight off its endpoint, where the web shows a
 *    wide table a phone cannot fit. Tapping a row opens the whole record;
 *  - [obj], a single object endpoint — an overview, a settings payload, a profile.
 *
 * The list and object engines exist because writing 90 near-identical table
 * screens by hand would mean 90 chances to mistype a field name against a moving
 * API, and a mistyped field shows up as a blank screen rather than a build error.
 */

/** A list screen straight from its endpoint. */
private fun list(
    route: String,
    label: String,
    icon: ImageVector,
    spec: ListSpec,
    c: AppContainer,
    section: String? = null,
    bottom: Boolean = false,
) = PortalDestination(route, label, icon, section, showInBottomNav = bottom) {
    RemoteListScreen(spec, c.dynamic::get)
}

/** An object screen — overview, settings, profile. */
private fun obj(
    route: String,
    label: String,
    icon: ImageVector,
    path: String,
    c: AppContainer,
    section: String? = null,
    bottom: Boolean = false,
    root: String? = null,
    intro: String? = null,
) = PortalDestination(route, label, icon, section, showInBottomNav = bottom) {
    RemoteObjectScreen(path, c.dynamic::get, root = root, intro = intro)
}

/* ── shared specs ──────────────────────────────────────────────────────────── */

private val patientsSpec = ListSpec(
    path = "patients",
    title = listOf("name"),
    subtitle = listOf("phone"),
    meta = listOf("conditions"),
    trailing = listOf("blood"),
    searchable = true,
    searchHint = "Name, mobile or patient ID",
    emptyTitle = "No patients yet",
    emptyBody = "Register the first patient from the desk or the solo console.",
)

private val appointmentsSpec = ListSpec(
    path = "appointments",
    title = listOf("patient.name", "patientName", "name"),
    subtitle = listOf("scheduledAt", "date", "startsAt"),
    meta = listOf("doctor.name", "doctorName", "chamber.name", "type"),
    emptyTitle = "No appointments",
)

private val messagesSpec = ListSpec(
    path = "messages/inbox",
    title = listOf("patient.name", "patientName", "name", "from"),
    subtitle = listOf("lastMessage", "preview", "body", "message"),
    meta = listOf("createdAt", "at", "updatedAt"),
    emptyTitle = "No messages",
    emptyBody = "Patient messages land here.",
)

private val labOrdersSpec = ListSpec(
    path = "lab-orders",
    title = listOf("patient.name", "patientName"),
    subtitle = listOf("status"),
    meta = listOf("createdAt"),
    emptyTitle = "No lab orders",
)

private val auditSpec = ListSpec(
    path = "audit",
    title = listOf("action", "event", "type"),
    subtitle = listOf("actor", "user.name", "userName", "actorName"),
    meta = listOf("createdAt", "at"),
    emptyTitle = "Nothing logged yet",
    emptyBody = "Every privileged action is recorded here.",
)

private val drugsSpec = ListSpec(
    path = "drugs",
    title = listOf("name"),
    subtitle = listOf("generic"),
    meta = listOf("manufacturer", "drugClass"),
    trailing = listOf("priceBdt"),
    searchable = true,
    searchHint = "Brand, generic or manufacturer",
    emptyTitle = "Nothing in the catalogue",
)

/* ── doctor ────────────────────────────────────────────────────────────────── */

fun doctorDestinations(c: AppContainer): List<PortalDestination> = listOf(
    PortalDestination("doctor_dashboard", "Dashboard", Icons.Filled.Dashboard, section = "Clinic", showInBottomNav = true) {
        DoctorDashboardScreen(vm = remember { DashboardViewModel(c.clinic) })
    },
    PortalDestination("doctor_queue", "Queue", Icons.Filled.Groups, showInBottomNav = true) {
        DoctorQueueScreen(c.dynamic)
    },
    PortalDestination("doctor_patients", "Patients", Icons.Filled.People, showInBottomNav = true) {
        DoctorPatientsScreen(vm = remember { PatientsViewModel(c.clinic) }, repo = c.dynamic)
    },
    list("doctor_appointments", "Appointments", Icons.Filled.CalendarMonth, appointmentsSpec, c, bottom = true),
    list("doctor_requests", "Appointment requests", Icons.Filled.PendingActions, ListSpec(
        path = "appointments/requests",
        title = listOf("patient.name", "patientName", "name"),
        subtitle = listOf("preferredAt", "requestedAt", "createdAt"),
        emptyTitle = "No requests waiting",
    ), c),
    list("doctor_messages", "Messages", Icons.AutoMirrored.Filled.Chat, messagesSpec, c),

    PortalDestination("doctor_solo", "Solo Console", Icons.Filled.PersonPin, section = "Care") {
        DoctorSoloScreen(c.dynamic)
    },
    PortalDestination("doctor_prescribe", "Prescription", Icons.Filled.EditNote) {
        DoctorPrescribeScreen(c.dynamic)
    },
    PortalDestination("doctor_drugs", "Drug Search", Icons.Filled.Medication) { DrugSearchScreen(c.dynamic) },
    PortalDestination("doctor_followups", "Follow-up Center", Icons.Filled.Update) { FollowUpsScreen(c.dynamic) },
    list("doctor_refills", "Refill requests", Icons.Filled.Autorenew, ListSpec(
        path = "refills",
        title = listOf("patient.name", "patientName", "name", "medicine"),
        subtitle = listOf("status"),
        meta = listOf("createdAt", "requestedAt"),
        emptyTitle = "No refill requests",
    ), c),
    list("doctor_labs", "Lab orders", Icons.Filled.Science, labOrdersSpec, c),
    list("doctor_alerts", "Vitals alerts", Icons.Filled.MonitorHeart, ListSpec(
        path = "vitals/alerts",
        title = listOf("patient.name", "patientName", "name"),
        subtitle = listOf("reason", "message", "kind"),
        meta = listOf("recordedAt", "createdAt"),
        emptyTitle = "No vitals out of range",
        emptyBody = "Readings your patients record at home are checked against their ranges.",
    ), c),
    list("doctor_inventory", "Inventory", Icons.Filled.Inventory2, ListSpec(
        path = "inventory",
        title = listOf("name"),
        subtitle = listOf("generic", "category"),
        trailing = listOf("quantity", "stock"),
        searchable = true,
        emptyTitle = "Nothing in stock",
    ), c),
    PortalDestination("doctor_teleconsult", "Teleconsult", Icons.Filled.Videocam) { TeleconsultScreen(c.dynamic) },

    PortalDestination("doctor_ward", "Bed board", Icons.Filled.Hotel, section = "Ward") {
        HospitalBoardScreen(c.dynamic)
    },
    PortalDestination("doctor_inpatients", "Inpatients", Icons.Filled.People) { AdmissionsScreen(c.dynamic) },
    PortalDestination("doctor_ai", "AI Chat", Icons.Filled.SmartToy) { AiChatScreen(c.dynamic) },

    obj("doctor_analytics", "Analytics", Icons.Filled.BarChart, "doctor/analytics", c, section = "Practice"),
    list("doctor_reviews", "Patient reviews", Icons.Filled.StarRate, ListSpec(
        path = "doctor/reviews",
        title = listOf("patient.name", "patientName", "name"),
        subtitle = listOf("comment", "text", "body"),
        trailing = listOf("rating", "stars"),
        emptyTitle = "No reviews yet",
    ), c),
    list("doctor_assistants", "My Assistants", Icons.Filled.SupervisorAccount, ListSpec(
        path = "assistants",
        title = listOf("name"),
        subtitle = listOf("phone", "email"),
        emptyTitle = "No assistant linked",
        emptyBody = "An admin can invite one, or run the Solo Console without any.",
    ), c),
    list("doctor_chambers", "My Chambers", Icons.Filled.Business, ListSpec(
        path = "me/doctor/chambers",
        title = listOf("name"),
        subtitle = listOf("address", "city"),
        meta = listOf("schedule"),
        emptyTitle = "No chamber yet",
    ), c),

    obj("doctor_profile", "Profile", Icons.Filled.Person, "doctor/profile", c, section = "Account"),
    obj("doctor_settings", "Settings", Icons.Filled.Settings, "doctor/settings", c),
    obj(
        "doctor_billing", "Subscription", Icons.Filled.CreditCard, "billing/subscription", c,
        intro = "Payment and plan changes are on the web — this is the read-only view.",
    ),
    *hospitalModules(c, "doctor", setOf(HospitalModule.CRITICAL_CARE, HospitalModule.THEATRE, HospitalModule.IMAGING, HospitalModule.BLOOD)).toTypedArray(),
    *staffSelfService(c, "doctor").toTypedArray(),
    PortalDestination("doctor_help", "Help & FAQ", Icons.AutoMirrored.Filled.Help) { HelpScreen(c.dynamic, Portals.DOCTOR) },
)

/* ── assistant / desk ──────────────────────────────────────────────────────── */

fun assistantDestinations(c: AppContainer): List<PortalDestination> = listOf(
    obj("desk_dashboard", "Dashboard", Icons.Filled.Dashboard, "dashboard/assistant", c, section = "Reception", bottom = true),
    PortalDestination("desk_register", "Register Patient", Icons.Filled.PersonAdd, showInBottomNav = true) {
        RegisterPatient(c.dynamic) {}
    },
    PortalDestination("desk_queue", "Queue", Icons.Filled.Groups, showInBottomNav = true) { DeskQueueScreen(c.dynamic) },
    list("desk_appointments", "Appointments", Icons.Filled.CalendarMonth, appointmentsSpec, c, bottom = true),
    list("desk_requests", "Appointment requests", Icons.Filled.PendingActions, ListSpec(
        path = "appointments/requests",
        title = listOf("patient.name", "patientName", "name"),
        subtitle = listOf("preferredAt", "createdAt"),
        emptyTitle = "No requests waiting",
    ), c),
    list("desk_messages", "Messages", Icons.AutoMirrored.Filled.Chat, messagesSpec, c),

    PortalDestination("desk_upload", "Upload Reports", Icons.Filled.UploadFile, section = "Records", showInBottomNav = true) {
        DeskUploadScreen(c.dynamic)
    },
    list("desk_labs", "Lab orders", Icons.Filled.Science, labOrdersSpec, c),
    list("desk_pharmacy", "Pharmacy", Icons.Filled.LocalPharmacy, ListSpec(
        path = "pharmacy/orders",
        title = listOf("patient.name", "patientName", "name"),
        subtitle = listOf("status"),
        trailing = listOf("totalBdt", "total"),
        emptyTitle = "No pharmacy orders",
    ), c),
    list("desk_vaccines", "Vaccines", Icons.Filled.Vaccines, ListSpec(
        path = "vaccinations",
        title = listOf("patient.name", "patientName", "vaccine", "name"),
        subtitle = listOf("dueAt", "scheduledAt", "status"),
        emptyTitle = "Nothing scheduled",
    ), c),
    list("desk_patients", "Patient Directory", Icons.Filled.People, patientsSpec, c),

    PortalDestination("desk_ward", "Bed board", Icons.Filled.Hotel, section = "Ward") {
        HospitalBoardScreen(c.dynamic)
    },
    PortalDestination("desk_admissions", "Admissions", Icons.Filled.People) { AdmissionsScreen(c.dynamic) },

    list("desk_billing", "Billing", Icons.AutoMirrored.Filled.ReceiptLong, ListSpec(
        path = "desk/billing",
        title = listOf("patient.name", "patientName", "name"),
        subtitle = listOf("status", "method"),
        trailing = listOf("amountBdt", "amount", "feeBdt"),
        emptyTitle = "Nothing billed today",
    ), c, section = "Money"),
    obj("desk_dayend", "Day-end summary", Icons.Filled.Summarize, "desk/billing/day-end", c),

    obj("desk_profile", "My profile", Icons.Filled.Person, "assistants/profile", c, section = "Account"),
    obj("desk_settings", "Settings", Icons.Filled.Settings, "assistants/prefs", c),
    *hospitalModules(c, "desk", setOf(HospitalModule.CRITICAL_CARE, HospitalModule.THEATRE, HospitalModule.IMAGING, HospitalModule.BLOOD, HospitalModule.EQUIPMENT, HospitalModule.PROCUREMENT, HospitalModule.HR, HospitalModule.CASHIER, HospitalModule.RECORDS, HospitalModule.INCIDENTS)).toTypedArray(),
    *staffSelfService(c, "desk").toTypedArray(),
    PortalDestination("desk_help", "Help & FAQ", Icons.AutoMirrored.Filled.Help) { HelpScreen(c.dynamic, Portals.ASSISTANT) },
)

/* ── patient ───────────────────────────────────────────────────────────────── */

fun patientDestinations(c: AppContainer): List<PortalDestination> = listOf(
    PortalDestination("patient_home", "Home", Icons.Filled.Dashboard, section = "My health", showInBottomNav = true) {
        PatientHomeScreen(c.dynamic)
    },
    PortalDestination("patient_medicines", "Medicines", Icons.Filled.Medication, showInBottomNav = true) {
        PatientMedicinesScreen(c.dynamic)
    },
    PortalDestination("patient_history", "History", Icons.Filled.History, showInBottomNav = true) {
        PatientHistoryScreen(c.dynamic)
    },
    PortalDestination("patient_appointments", "Appointments", Icons.Filled.CalendarMonth, showInBottomNav = true) {
        PatientAppointmentsScreen(c.dynamic)
    },
    PortalDestination("patient_vitals", "My readings", Icons.Filled.MonitorHeart, showInBottomNav = true) {
        PatientVitalsScreen(c.dynamic)
    },

    list("patient_reports", "My reports", Icons.Filled.Description, ListSpec(
        path = "me/reports",
        title = listOf("type", "title", "labSource"),
        subtitle = listOf("createdAt", "uploadedAt"),
        emptyTitle = "No reports uploaded",
        emptyBody = "Reports your chamber uploads for you appear here.",
    ), c, section = "Records"),
    list("patient_labs", "Lab orders", Icons.Filled.Science, ListSpec(
        path = "me/lab-orders",
        title = listOf("status", "accession"),
        subtitle = listOf("createdAt"),
        emptyTitle = "No lab orders",
    ), c),
    list("patient_lab_results", "Lab results", Icons.Filled.Biotech, ListSpec(
        path = "me/lab-results",
        collection = "reports",
        title = listOf("tests"),
        subtitle = listOf("releasedAt"),
        emptyTitle = "No released lab reports yet",
    ), c),
    list("patient_vaccines", "Vaccinations", Icons.Filled.Vaccines, ListSpec(
        path = "me/vaccinations",
        title = listOf("vaccine", "name"),
        subtitle = listOf("status", "dueAt", "givenAt"),
        emptyTitle = "Nothing recorded",
    ), c),
    list("patient_problems", "Conditions", Icons.Filled.Healing, ListSpec(
        path = "me/conditions",
        title = listOf("name", "label", "condition"),
        subtitle = listOf("since", "createdAt", "status"),
        emptyTitle = "Nothing on record",
    ), c),

    list("patient_refills", "Refill requests", Icons.Filled.Autorenew, ListSpec(
        path = "me/refills",
        title = listOf("medicine", "name"),
        subtitle = listOf("status"),
        meta = listOf("createdAt"),
        emptyTitle = "No refill requested",
    ), c, section = "Care"),
    list("patient_reminders", "Reminders", Icons.Filled.Alarm, ListSpec(
        path = "me/reminders",
        title = listOf("title", "name", "medicine"),
        subtitle = listOf("time", "at", "schedule"),
        emptyTitle = "No reminders set",
    ), c),
    list("patient_doctors", "My doctors", Icons.Filled.MedicalServices, ListSpec(
        path = "me/doctors",
        title = listOf("name"),
        subtitle = listOf("specialty", "speciality"),
        meta = listOf("organizationName", "chamber"),
        emptyTitle = "No doctor linked yet",
    ), c),
    list("patient_messages", "Messages", Icons.AutoMirrored.Filled.Chat, ListSpec(
        path = "me/messages",
        title = listOf("doctor.name", "doctorName", "from", "sender"),
        subtitle = listOf("body", "message", "text"),
        meta = listOf("createdAt"),
        emptyTitle = "No messages",
    ), c),
    list("patient_family", "Family", Icons.Filled.FamilyRestroom, ListSpec(
        path = "me/family",
        title = listOf("name"),
        subtitle = listOf("relation", "relationship"),
        meta = listOf("phone"),
        emptyTitle = "Nobody linked",
        emptyBody = "Link a family member to manage their appointments too.",
    ), c),
    list("patient_shares", "Shared records", Icons.Filled.Share, ListSpec(
        path = "me/record-shares",
        title = listOf("withName", "doctorName", "name", "id"),
        subtitle = listOf("expiresAt", "createdAt"),
        emptyTitle = "Nothing shared",
        emptyBody = "A share gives one doctor time-limited access to your records.",
    ), c),

    PortalDestination("patient_admission", "My bed", Icons.Filled.Hotel, section = "Records") {
        MyAdmissionScreen(c.dynamic)
    },
    PortalDestination("patient_checkin", "Check in by QR", Icons.Filled.QrCodeScanner, section = "More", showInBottomNav = false) {
        SelfCheckInScreen(c.dynamic)
    },
    PortalDestination("patient_blood", "Need blood?", Icons.Filled.Bloodtype) {
        BloodSearchScreen(c.dynamic)
    },
    list("patient_imaging", "Scans & X-rays", Icons.Filled.CameraAlt, ListSpec(
        path = "me/imaging",
        collection = "studies",
        title = listOf("studyName"),
        subtitle = listOf("modality"),
        meta = listOf("signedAt", "orderedAt"),
        emptyTitle = "No signed scan reports yet",
    ), c),
    obj("patient_profile", "Profile", Icons.Filled.Person, "me", c),
    PortalDestination("patient_help", "Help & FAQ", Icons.AutoMirrored.Filled.Help) { HelpScreen(c.dynamic, Portals.PATIENT) },
)

/* ── hospital / organization ───────────────────────────────────────────────── */

fun orgDestinations(c: AppContainer): List<PortalDestination> = listOf(
    obj("org_dashboard", "Dashboard", Icons.Filled.Dashboard, "org/overview", c, section = "Hospital Management", bottom = true),
    list("org_activity", "Activity", Icons.Filled.BarChart, ListSpec(
        path = "org/activity",
        title = listOf("doctor.name", "doctorName", "name", "label"),
        subtitle = listOf("date", "createdAt"),
        trailing = listOf("count", "visits", "total"),
        emptyTitle = "No activity recorded",
    ), c),
    PortalDestination("org_announcements", "Announcements", Icons.Filled.Campaign) {
        OrgAnnouncementsScreen(c.dynamic)
    },
    PortalDestination("org_doctors", "Doctors", Icons.Filled.MedicalServices, showInBottomNav = true) {
        OrgDoctorsScreen(c.dynamic)
    },
    PortalDestination("org_staff", "Staff & roles", Icons.Filled.Badge) {
        AdminStaffScreen(c.dynamic)
    },
    PortalDestination("org_roles", "Roles & permissions", Icons.Filled.AdminPanelSettings) {
        RolesPermissionsScreen(c.dynamic)
    },
    PortalDestination("org_branches", "Branches", Icons.Filled.Business) {
        BranchesScreen(c.dynamic)
    },
    PortalDestination("org_chambers", "Chambers", Icons.Filled.Store) {
        ChambersScreen(c.dynamic)
    },
    obj("org_billing", "Subscription", Icons.AutoMirrored.Filled.ReceiptLong, "org/billing", c),
    PortalDestination("org_settings", "Hospital settings", Icons.Filled.Settings) {
        HospitalSettingsScreen(c.dynamic)
    },

    PortalDestination("org_hospital", "Bed board", Icons.Filled.Hotel, section = "Wards & Beds", showInBottomNav = true) {
        HospitalBoardScreen(c.dynamic)
    },
    PortalDestination("org_admissions", "Admissions", Icons.Filled.People, showInBottomNav = true) {
        AdmissionsScreen(c.dynamic)
    },
    PortalDestination("org_wards", "Wards & beds", Icons.Filled.MeetingRoom) { WardsScreen(c.dynamic) },

    PortalDestination("org_register", "Reception & registration", Icons.Filled.PersonAdd, section = "Front Desk & Pharmacy") {
        RegisterPatient(c.dynamic) {}
    },
    list("org_pharmacy", "Pharmacy", Icons.Filled.LocalPharmacy, ListSpec(
        path = "pharmacy/orders",
        title = listOf("patient.name", "patientName", "name"),
        subtitle = listOf("status"),
        trailing = listOf("totalBdt", "total"),
        emptyTitle = "No pharmacy orders",
    ), c),
    list("org_inventory", "Inventory & stores", Icons.Filled.Inventory2, ListSpec(
        path = "inventory",
        title = listOf("name"),
        subtitle = listOf("generic", "category"),
        trailing = listOf("quantity", "stock"),
        searchable = true,
        emptyTitle = "Nothing in stock",
    ), c),

    PortalDestination("org_lab_worklist", "Lab & pathology", Icons.Filled.Science, section = "Diagnostics") {
        LabWorklistScreen(c.dynamic)
    },
    list("org_lab_tests", "Lab test catalogue", Icons.Filled.Biotech, ListSpec(
        path = "lab/tests",
        title = listOf("name"),
        subtitle = listOf("code", "specimenType", "department"),
        trailing = listOf("priceBdt", "price"),
        searchable = true,
        searchHint = "Test name or code",
        emptyTitle = "Catalogue is empty",
    ), c),
    list("org_lab_qc", "Lab QC", Icons.Filled.Checklist, ListSpec(
        path = "lab/qc/lots",
        collection = "lots",
        title = listOf("test.name", "lotNo"),
        subtitle = listOf("lotNo", "level"),
        trailing = listOf("latest.value"),
        status = listOf("latest.verdict"),
        emptyTitle = "No QC lots configured",
    ), c),

    *hospitalModules(c, "org", HospitalModule.entries.toSet()).toTypedArray(),

    list("org_analysers", "Lab analysers", Icons.Filled.Memory, ListSpec(
        path = "interop/analysers",
        title = listOf("name"),
        subtitle = listOf("keyPrefix"),
        meta = listOf("lastSeenAt", "createdAt"),
        emptyTitle = "No analysers registered",
    ), c, section = "Governance"),
    obj("org_pacs", "PACS connection", Icons.Filled.CameraAlt, "interop/pacs", c),
    list("org_outbox", "Message outbox", Icons.Filled.Outbox, ListSpec(
        path = "notifications/outbox",
        title = listOf("channel", "eventKey"),
        subtitle = listOf("recipient", "lastError"),
        meta = listOf("sentAt", "createdAt"),
        emptyTitle = "No queued or sent messages",
    ), c),
    list("org_audit", "Audit log", Icons.AutoMirrored.Filled.FactCheck, auditSpec, c),

    PortalDestination("org_help", "Help & FAQ", Icons.AutoMirrored.Filled.Help, section = "Account") {
        HelpScreen(c.dynamic, Portals.ORG)
    },
)

/* ── diagnostic lab ────────────────────────────────────────────────────────── */

fun labDestinations(c: AppContainer): List<PortalDestination> = listOf(
    PortalDestination("lab_worklist", "Worklist", Icons.Filled.Science, section = "Bench", showInBottomNav = true) {
        LabWorklistScreen(c.dynamic)
    },
    list("lab_catalogue", "Test catalogue", Icons.Filled.Biotech, ListSpec(
        path = "lab/tests",
        title = listOf("name"),
        subtitle = listOf("code", "specimenType", "department"),
        trailing = listOf("priceBdt", "price"),
        searchable = true,
        searchHint = "Test name or code",
        emptyTitle = "Catalogue is empty",
    ), c, bottom = true),
    list("lab_orders", "All orders", Icons.AutoMirrored.Filled.ListAlt, labOrdersSpec, c, bottom = true),
    list("lab_qc", "Quality control", Icons.Filled.Checklist, ListSpec(
        path = "lab/qc/lots",
        collection = "lots",
        title = listOf("test.name", "lotNo"),
        subtitle = listOf("lotNo", "level"),
        trailing = listOf("latest.value"),
        status = listOf("latest.verdict"),
        emptyTitle = "No QC lots configured",
    ), c),
    PortalDestination("lab_inpatients", "Inpatients", Icons.Filled.Hotel, section = "Wards") {
        // Read-only: a technologist needs the ward and bed to collect a sample,
        // and nothing more. The server refuses writes for this role anyway.
        AdmissionsScreen(c.dynamic, canWrite = false)
    },
    PortalDestination("lab_beds", "Bed board", Icons.Filled.MeetingRoom) {
        HospitalBoardScreen(c.dynamic, canWrite = false)
    },

    list("lab_invoices", "Invoices", Icons.AutoMirrored.Filled.ReceiptLong, ListSpec(
        path = "invoices",
        title = listOf("number", "invoiceNumber", "patient.name"),
        subtitle = listOf("status"),
        trailing = listOf("totalBdt", "total", "dueBdt"),
        emptyTitle = "No invoices",
    ), c, section = "Money"),
    PortalDestination("lab_help", "Help & FAQ", Icons.AutoMirrored.Filled.Help, section = "Account") {
        HelpScreen(c.dynamic, Portals.LAB)
    },
)

/* ── clinic admin ──────────────────────────────────────────────────────────── */

fun adminDestinations(c: AppContainer): List<PortalDestination> = listOf(
    obj("admin_dashboard", "Dashboard", Icons.Filled.Dashboard, "dashboard/admin", c, section = "Overview", bottom = true),
    obj("admin_analytics", "Analytics", Icons.Filled.BarChart, "dashboard/admin/analytics", c),

    list("admin_patients", "Patients", Icons.Filled.People, patientsSpec, c, section = "Clinic", bottom = true),
    list("admin_appointments", "Appointments", Icons.Filled.CalendarMonth, appointmentsSpec, c, bottom = true),
    list("admin_queue", "Queue", Icons.Filled.Groups, ListSpec(
        path = "queue",
        title = listOf("name", "patient.name"),
        subtitle = listOf("meta", "status"),
        lead = listOf("token"),
        emptyTitle = "Queue is empty",
    ), c),
    list("admin_prescriptions", "Prescriptions", Icons.Filled.EditNote, ListSpec(
        path = "admin/prescriptions",
        title = listOf("patient.name", "patientName"),
        subtitle = listOf("dx", "doctor.name", "doctorName"),
        meta = listOf("issuedAt", "createdAt"),
        emptyTitle = "No prescriptions yet",
    ), c),
    list("admin_doctors", "Doctors", Icons.Filled.MedicalServices, ListSpec(
        path = "admin/doctors",
        title = listOf("name"),
        subtitle = listOf("specialty", "speciality", "phone"),
        meta = listOf("email"),
        emptyTitle = "No doctors yet",
    ), c, bottom = true),
    PortalDestination("admin_staff", "Staff & Roles", Icons.Filled.Badge) { AdminStaffScreen(c.dynamic) },
    PortalDestination("admin_roles", "Roles & permissions", Icons.Filled.AdminPanelSettings) {
        RolesPermissionsScreen(c.dynamic)
    },
    PortalDestination("admin_chambers", "Chambers", Icons.Filled.Business) {
        ChambersScreen(c.dynamic)
    },
    list("admin_drugs", "Medicine catalog", Icons.Filled.Medication, drugsSpec, c),
    list("admin_reviews", "Patient reviews", Icons.Filled.StarRate, ListSpec(
        path = "admin/reviews",
        title = listOf("patient.name", "patientName", "name"),
        subtitle = listOf("comment", "text"),
        trailing = listOf("rating"),
        emptyTitle = "No reviews",
    ), c),

    list("admin_blood_donors", "Blood donors", Icons.Filled.Bloodtype, ListSpec(
        path = "admin/blood/donors",
        title = listOf("name"),
        subtitle = listOf("district", "area"),
        trailing = listOf("blood", "bloodGroup"),
        searchable = true,
        emptyTitle = "No donors listed",
    ), c, section = "Blood support"),
    list("admin_blood_requests", "Blood requests", Icons.Filled.VolunteerActivism, ListSpec(
        path = "admin/blood/requests",
        title = listOf("name", "patientName"),
        subtitle = listOf("blood", "bloodGroup", "hospital"),
        meta = listOf("neededAt", "createdAt"),
        emptyTitle = "No requests",
    ), c),
    list("admin_blood_contacts", "Contact messages", Icons.Filled.ContactMail, ListSpec(
        path = "admin/blood/contacts",
        title = listOf("name", "from"),
        subtitle = listOf("message", "body"),
        meta = listOf("createdAt"),
        emptyTitle = "No messages",
    ), c),
    list("admin_blood_emails", "Email log", Icons.Filled.MarkEmailRead, ListSpec(
        path = "admin/blood/email-logs",
        title = listOf("to", "email", "subject"),
        subtitle = listOf("status"),
        meta = listOf("createdAt", "sentAt"),
        emptyTitle = "Nothing sent",
    ), c),

    obj("admin_billing", "Subscription", Icons.Filled.CreditCard, "billing/subscription", c, section = "Money"),
    list("admin_payments", "Payments", Icons.Filled.Payments, ListSpec(
        path = "billing/payments",
        title = listOf("patient.name", "patientName", "reference", "id"),
        subtitle = listOf("method", "status"),
        trailing = listOf("amountBdt", "amount"),
        emptyTitle = "No payments",
    ), c),
    list("admin_invoices", "Invoices", Icons.AutoMirrored.Filled.ReceiptLong, ListSpec(
        path = "invoices",
        title = listOf("number", "invoiceNumber", "patient.name"),
        subtitle = listOf("status"),
        trailing = listOf("totalBdt", "total"),
        emptyTitle = "No invoices",
    ), c),
    list("admin_dues", "Outstanding dues", Icons.Filled.MoneyOff, ListSpec(
        path = "billing/dues",
        title = listOf("patient.name", "patientName", "name"),
        subtitle = listOf("invoiceNumber", "number"),
        trailing = listOf("dueBdt", "due", "balance"),
        emptyTitle = "Nothing outstanding",
    ), c),
    obj("admin_gateway", "Payment gateway", Icons.Filled.AccountBalance, "billing/gateway", c),
    list("admin_services", "Service charges", Icons.Filled.Sell, ListSpec(
        path = "billing/services",
        title = listOf("name", "label"),
        subtitle = listOf("category"),
        trailing = listOf("priceBdt", "price"),
        emptyTitle = "No services priced",
    ), c),

    PortalDestination("admin_hospital", "Bed board", Icons.Filled.Hotel, section = "Hospital") {
        HospitalBoardScreen(c.dynamic)
    },
    PortalDestination("admin_admissions", "Admissions", Icons.Filled.Hotel) { AdmissionsScreen(c.dynamic) },
    PortalDestination("admin_wards", "Wards & beds", Icons.Filled.MeetingRoom) { WardsScreen(c.dynamic) },

    list("admin_audit", "Audit log", Icons.AutoMirrored.Filled.FactCheck, auditSpec, c, section = "Safety"),
    PortalDestination("admin_flags", "Feature flags", Icons.Filled.Flag) { FeatureFlagsScreen(c.dynamic) },

    obj("admin_org", "Organization", Icons.Filled.CorporateFare, "admin/organization", c, section = "System"),
    PortalDestination("admin_branches", "Branches", Icons.Filled.Business) {
        BranchesScreen(c.dynamic)
    },
    list("admin_outbox", "Message outbox", Icons.Filled.Outbox, ListSpec(
        path = "notifications/outbox",
        title = listOf("channel", "eventKey"),
        subtitle = listOf("recipient", "lastError"),
        meta = listOf("sentAt", "createdAt"),
        emptyTitle = "No queued or sent messages",
    ), c),
    list("admin_analysers", "Lab analysers", Icons.Filled.Memory, ListSpec(
        path = "interop/analysers",
        title = listOf("name"),
        subtitle = listOf("keyPrefix"),
        meta = listOf("lastSeenAt", "createdAt"),
        emptyTitle = "No analysers registered",
    ), c),
    obj("admin_pacs", "PACS connection", Icons.Filled.CameraAlt, "interop/pacs", c),
    PortalDestination("admin_settings", "Settings", Icons.Filled.Settings) {
        HospitalSettingsScreen(c.dynamic)
    },
    obj("admin_theme", "Theme & branding", Icons.Filled.Palette, "admin/theme", c),
    obj("admin_content", "Website content", Icons.AutoMirrored.Filled.Article, "admin/content", c),
    obj("admin_apimap", "API map", Icons.Filled.Hub, "admin/api-map", c),
    *hospitalModules(c, "admin", HospitalModule.entries.toSet()).toTypedArray(),
    PortalDestination("admin_help", "Help & FAQ", Icons.AutoMirrored.Filled.Help) { HelpScreen(c.dynamic, Portals.ADMIN) },
)

/* ── platform backend ──────────────────────────────────────────────────────── */

fun backendDestinations(c: AppContainer): List<PortalDestination> = listOf(
    obj("backend_dashboard", "Dashboard", Icons.Filled.Dashboard, "platform/overview", c, section = "Platform", bottom = true),
    PortalDestination("backend_users", "User management", Icons.Filled.Badge, showInBottomNav = true) {
        PlatformUsersScreen(c.dynamic)
    },
    list("backend_orgs", "Organizations", Icons.Filled.Business, ListSpec(
        path = "platform/organizations",
        title = listOf("name"),
        subtitle = listOf("slug", "kind"),
        meta = listOf("createdAt"),
        searchable = true,
        emptyTitle = "No organizations",
    ), c, bottom = true),
    list("backend_doctors", "Doctors", Icons.Filled.MedicalServices, ListSpec(
        path = "platform/doctors",
        title = listOf("name"),
        subtitle = listOf("organizationName", "organization.name"),
        meta = listOf("phone", "email"),
        searchable = true,
        emptyTitle = "No doctors",
    ), c),

    list("backend_plans", "Subscription plans", Icons.Filled.CreditCard, ListSpec(
        path = "platform/plans",
        title = listOf("name", "code"),
        subtitle = listOf("interval", "period"),
        trailing = listOf("priceBdt", "price", "amount"),
        emptyTitle = "No plans",
    ), c, section = "Revenue"),
    list("backend_payments", "Payments", Icons.Filled.Payments, ListSpec(
        path = "platform/payments",
        title = listOf("organizationName", "organization.name", "reference", "id"),
        subtitle = listOf("method", "status"),
        trailing = listOf("amountBdt", "amount"),
        emptyTitle = "No payments",
    ), c),
    obj("backend_gateway", "Payment gateway", Icons.Filled.AccountBalance, "platform/gateway", c),

    obj("backend_sms", "SMS gateway", Icons.Filled.Sms, "integrations", c, section = "Integrations", root = "sms",
        intro = "Secrets are masked by the server and are edited on the web."),
    obj("backend_email", "Email gateway", Icons.Filled.Email, "integrations", c, root = "email"),
    obj("backend_push", "Push notifications", Icons.Filled.NotificationsActive, "integrations", c, root = "push"),
    obj("backend_storage", "File storage", Icons.Filled.Storage, "integrations", c, root = "storage"),
    obj("backend_ai", "AI provider", Icons.Filled.SmartToy, "integrations", c, root = "ai"),
    obj("backend_webhooks", "Webhooks", Icons.Filled.Webhook, "integrations", c, root = "webhooks"),
    obj("backend_bkash", "bKash", Icons.Filled.PhoneAndroid, "integrations", c, root = "bkash"),
    obj("backend_nagad", "Nagad", Icons.Filled.PhoneAndroid, "integrations", c, root = "nagad"),
    list("backend_smstemplates", "SMS templates", Icons.Filled.Textsms, ListSpec(
        path = "platform/sms-templates",
        title = listOf("key", "name"),
        subtitle = listOf("body", "text", "template"),
        emptyTitle = "No templates",
    ), c),

    list("backend_patients", "Patients", Icons.Filled.People, ListSpec(
        path = "platform/patients",
        title = listOf("name"),
        subtitle = listOf("organizationName", "organization.name"),
        meta = listOf("phone"),
        searchable = true,
        emptyTitle = "No patients",
    ), c, section = "Clinical ops"),
    list("backend_rx", "Prescriptions", Icons.Filled.EditNote, ListSpec(
        path = "platform/prescriptions",
        title = listOf("patient.name", "patientName"),
        subtitle = listOf("doctor.name", "doctorName", "dx"),
        meta = listOf("issuedAt", "createdAt"),
        emptyTitle = "No prescriptions",
    ), c),
    list("backend_reports", "Reports", Icons.Filled.Description, ListSpec(
        path = "platform/reports",
        title = listOf("type", "title", "labSource"),
        subtitle = listOf("patient.name", "patientName"),
        meta = listOf("createdAt"),
        emptyTitle = "No reports",
    ), c),
    list("backend_drugs", "Medicine catalog", Icons.Filled.Medication, drugsSpec, c),
    list("backend_messages", "Patient messages", Icons.AutoMirrored.Filled.Chat, ListSpec(
        path = "platform/messages",
        title = listOf("patient.name", "patientName", "name"),
        subtitle = listOf("organizationName", "organization.name", "lastMessage"),
        meta = listOf("createdAt", "updatedAt"),
        emptyTitle = "No messages",
    ), c),

    PortalDestination("backend_broadcast", "Broadcast", Icons.AutoMirrored.Filled.Send, section = "Tools") {
        BroadcastScreen(c.dynamic)
    },
    PortalDestination("backend_backups", "Backups", Icons.Filled.Backup) { BackupsScreen(c.dynamic) },
    obj("backend_apimap", "API map & status", Icons.Filled.Hub, "admin/api-map", c),

    PortalDestination("backend_ward", "Bed board", Icons.Filled.Hotel, section = "Hospital") {
        HospitalBoardScreen(c.dynamic, canWrite = false)
    },
    PortalDestination("backend_inpatients", "Admissions", Icons.Filled.People) {
        AdmissionsScreen(c.dynamic, canWrite = false)
    },

    list("backend_audit", "Audit log", Icons.AutoMirrored.Filled.FactCheck, auditSpec, c, section = "Safety"),
    list("backend_logins", "Login logs", Icons.Filled.History, ListSpec(
        path = "platform/login-logs",
        title = listOf("contact", "user.name", "userName", "email", "phone"),
        subtitle = listOf("result", "status", "ip"),
        meta = listOf("createdAt", "at", "userAgent"),
        emptyTitle = "Nothing logged",
    ), c),

    obj("backend_account", "My account", Icons.Filled.Person, "me", c, section = "Account"),
    PortalDestination("backend_help", "Help & FAQ", Icons.AutoMirrored.Filled.Help) { HelpScreen(c.dynamic, Portals.BACKEND) },
)

fun destinationsFor(portal: String, c: AppContainer): List<PortalDestination> = when (portal) {
    Portals.DOCTOR -> doctorDestinations(c)
    Portals.ASSISTANT -> assistantDestinations(c)
    Portals.PATIENT -> patientDestinations(c)
    Portals.ORG -> orgDestinations(c)
    Portals.LAB -> labDestinations(c)
    Portals.ADMIN -> adminDestinations(c)
    Portals.BACKEND -> backendDestinations(c)
    else -> doctorDestinations(c)
}
