package com.mydocbd.app

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.CompareArrows
import androidx.compose.material.icons.automirrored.filled.MenuBook
import androidx.compose.material.icons.automirrored.filled.PlaylistAdd
import androidx.compose.material.icons.filled.*
import androidx.compose.ui.graphics.vector.ImageVector
import com.mydocbd.data.AppContainer
import com.mydocbd.navigation.PortalDestination
import com.mydocbd.ui.ActionField
import com.mydocbd.ui.ActionSpec
import com.mydocbd.ui.ListSpec
import com.mydocbd.ui.RemoteListScreen
import com.mydocbd.ui.RemoteObjectScreen
import com.mydocbd.ui.firstText

/**
 * The hospital modules built on the web since 2026-11-03 — equipment, radiology,
 * the ledger, HR and payroll, the blood bank, the theatre, critical care,
 * procurement and incidents — exposed on the phone through the shared list,
 * object and typed action engines.
 *
 * Writes here follow the bounded Q5 set: answering an escalation, recording a
 * NEWS2 observation set, reporting an equipment fault, and approving/rejecting
 * leave or requisitions. Money, blood release, theatre checklist and payroll
 * approval stay web-only.
 *
 * Each list and action is gated by the server, not by this file: a portal shows
 * the entry, and someone without the permission sees the server's refusal.
 */

enum class HospitalModule { EQUIPMENT, IMAGING, LEDGER, HR, BLOOD, THEATRE, CRITICAL_CARE, PROCUREMENT, CASHIER, RECORDS, INCIDENTS }

private fun moduleList(
    route: String,
    label: String,
    icon: ImageVector,
    spec: ListSpec,
    c: AppContainer,
    section: String? = null,
    actions: List<ActionSpec> = emptyList(),
) = PortalDestination(route, label, icon, section, showInBottomNav = false) {
    RemoteListScreen(
        spec = spec,
        fetch = c.dynamic::get,
        actions = actions,
        submit = if (actions.isNotEmpty()) c.dynamic::post else null,
    )
}

private fun objOf(route: String, label: String, icon: ImageVector, path: String, c: AppContainer, section: String? = null, intro: String? = null) =
    PortalDestination(route, label, icon, section, showInBottomNav = false) { RemoteObjectScreen(path, c.dynamic::get, intro = intro) }

private const val READ_ONLY = "Read-only on the phone; act on the web."

private val recordObservationAction = ActionSpec(
    label = "Record observations",
    path = "admissions/{admissionId}/observations",
    fields = listOf(
        ActionField.IntField("respiratoryRate", "Respiratory rate (/min)", placeholder = "16", min = 0, max = 80),
        ActionField.IntField("spo2", "SpO2 (%)", placeholder = "98", min = 50, max = 100),
        ActionField.Toggle("onOxygen", "On supplemental oxygen", defaultValue = false),
        ActionField.IntField("systolicBp", "Systolic BP (mmHg)", placeholder = "120", min = 30, max = 300),
        ActionField.IntField("heartRate", "Heart rate (bpm)", placeholder = "76", min = 10, max = 300),
        ActionField.Choice(
            key = "consciousness",
            label = "Consciousness (ACVPU)",
            options = listOf("A", "C", "V", "P", "U"),
            optionLabels = mapOf(
                "A" to "A · Alert",
                "C" to "C · Confusion",
                "V" to "V · Voice",
                "P" to "P · Pain",
                "U" to "U · Unresponsive",
            ),
            defaultValue = "A",
        ),
        ActionField.DecimalField("temperature", "Temperature (°C)", placeholder = "36.8", min = 25.0, max = 45.0),
    ),
    submitLabel = "Save observations",
    successMessage = "Observation set recorded and scored with NEWS2.",
)

private val answerEscalationAction = ActionSpec(
    label = "Answer",
    path = "observations/escalations/{id}/acknowledge",
    fields = listOf(
        ActionField.Multiline(
            key = "response",
            label = "Clinical response",
            placeholder = "What you assessed, ordered or plan to do",
            minLength = 3,
            maxLength = 1000,
            lines = 3,
        ),
    ),
    confirmTitle = "Answer escalation",
    confirmBody = "Record your clinical response. An escalation can be answered once.",
    submitLabel = "Record answer",
    successMessage = "Escalation answered.",
    whenRow = { it.firstText("acknowledgedAt") == null },
)

private val reportFaultAction = ActionSpec(
    label = "Report fault",
    path = "equipment/{id}/faults",
    fields = listOf(
        ActionField.Multiline(
            key = "notes",
            label = "Fault description",
            placeholder = "What failed or looks unsafe",
            minLength = 3,
            maxLength = 1000,
            lines = 3,
        ),
    ),
    confirmTitle = "Report equipment fault?",
    confirmBody = "This marks the equipment under maintenance and takes it out of service immediately.",
    submitLabel = "Report fault",
    successMessage = "Fault reported; equipment moved to under maintenance.",
    whenRow = { !it.firstText("status").equals("retired", ignoreCase = true) },
)

private val approveLeaveAction = ActionSpec(
    label = "Approve",
    path = "hr/leave/{id}/approve",
    fields = listOf(
        ActionField.Text("note", "Decision note (optional)", required = false, maxLength = 300),
    ),
    confirmTitle = "Approve leave request?",
    confirmBody = "Approved leave updates the employee's attendance for those dates. You cannot decide your own leave.",
    submitLabel = "Approve",
    successMessage = "Leave request approved.",
    primary = true,
    whenRow = { it.firstText("status").equals("pending", ignoreCase = true) },
)

private val rejectLeaveAction = ActionSpec(
    label = "Reject",
    path = "hr/leave/{id}/reject",
    fields = listOf(
        ActionField.Text("note", "Reason (optional)", required = false, maxLength = 300),
    ),
    confirmTitle = "Reject leave request?",
    confirmBody = "The request will be marked rejected.",
    submitLabel = "Reject",
    successMessage = "Leave request rejected.",
    primary = false,
    whenRow = { it.firstText("status").equals("pending", ignoreCase = true) },
)

private val approveRequisitionAction = ActionSpec(
    label = "Approve",
    path = "procurement/requisitions/{id}/approve",
    confirmTitle = "Approve requisition?",
    confirmBody = "Once approved, purchasing can collect quotes or raise a purchase order. You cannot decide your own requisition.",
    submitLabel = "Approve",
    successMessage = "Requisition approved.",
    primary = true,
    whenRow = { it.firstText("status").equals("pending", ignoreCase = true) },
)

private val rejectRequisitionAction = ActionSpec(
    label = "Reject",
    path = "procurement/requisitions/{id}/reject",
    confirmTitle = "Reject requisition?",
    confirmBody = "The requisition will be marked rejected.",
    submitLabel = "Reject",
    successMessage = "Requisition rejected.",
    primary = false,
    whenRow = { it.firstText("status").equals("pending", ignoreCase = true) },
)

fun hospitalModules(c: AppContainer, prefix: String, modules: Set<HospitalModule>): List<PortalDestination> = buildList {
    var first = true
    fun section(): String? = if (first) { first = false; "Hospital" } else null

    if (HospitalModule.CRITICAL_CARE in modules) {
        add(moduleList(
            "${prefix}_critical_board",
            "Critical care board",
            Icons.Filled.MonitorHeart,
            ListSpec(
                path = "observations/board",
                collection = "patients",
                title = listOf("patient.name"),
                subtitle = listOf("ward", "bed"),
                meta = listOf("latest.recordedAt"),
                trailing = listOf("latest.news2"),
                status = listOf("latest.risk"),
                header = "Ranked by the latest NEWS2. Tap a patient to record observations.",
                emptyTitle = "Nobody in ICU, CCU or HDU",
            ),
            c,
            section(),
            actions = listOf(recordObservationAction),
        ))
        add(moduleList(
            "${prefix}_escalations",
            "Escalations",
            Icons.Filled.NotificationImportant,
            ListSpec(
                path = "observations/escalations",
                collection = "escalations",
                title = listOf("patient.name"),
                subtitle = listOf("ward", "bed"),
                meta = listOf("createdAt"),
                trailing = listOf("news2"),
                status = listOf("risk"),
                header = "Waiting for a clinician's answer. Tap a row to respond.",
                emptyTitle = "No escalation waiting",
            ),
            c,
            section(),
            actions = listOf(answerEscalationAction),
        ))
    }
    if (HospitalModule.THEATRE in modules) {
        add(moduleList("${prefix}_theatre", "Theatre schedule", Icons.Filled.MedicalServices, ListSpec(
            path = "theatre/cases",
            collection = "cases",
            title = listOf("procedure"),
            subtitle = listOf("patient.name", "surgeonName"),
            meta = listOf("scheduledStart"),
            trailing = listOf("theatre.name"),
            header = READ_ONLY,
            emptyTitle = "Nothing booked",
        ), c, section()))
        add(moduleList("${prefix}_theatre_utilisation", "Theatre utilisation", Icons.Filled.Balance, ListSpec(
            path = "theatre/utilisation",
            collection = "theatres",
            title = listOf("name"),
            subtitle = listOf("usedOfBookedPct", "completed"),
            trailing = listOf("usedMinutes"),
            header = "Last 30 days: minutes used of minutes booked.",
            emptyTitle = "No theatres",
        ), c, section()))
    }
    if (HospitalModule.IMAGING in modules) {
        add(moduleList("${prefix}_imaging", "Imaging", Icons.Filled.CameraAlt, ListSpec(
            path = "imaging/orders",
            collection = "orders",
            title = listOf("studyName"),
            subtitle = listOf("patient.name", "modality"),
            meta = listOf("orderedAt", "createdAt"),
            header = READ_ONLY,
            emptyTitle = "No imaging ordered",
        ), c, section()))
        add(moduleList("${prefix}_report_templates", "Report templates", Icons.Filled.Description, ListSpec(
            path = "imaging/templates",
            collection = "templates",
            title = listOf("name"),
            subtitle = listOf("modality", "impression"),
            header = READ_ONLY,
            emptyTitle = "No report templates",
        ), c, section()))
    }
    if (HospitalModule.CASHIER in modules) {
        // The drawer itself is opened and counted at the web counter; the app shows it.
        add(objOf("${prefix}_my_shift", "My cash shift", Icons.Filled.Payments, "cashier/shifts/current", c, section(),
            intro = "Your open shift: the float, the cash taken and what the drawer should hold."))
        add(moduleList("${prefix}_cashier_shifts", "Cashier shifts", Icons.Filled.AccountBalanceWallet, ListSpec(
            path = "cashier/shifts",
            collection = "shifts",
            title = listOf("cashierName"),
            subtitle = listOf("closeNote"),
            meta = listOf("openedAt"),
            trailing = listOf("varianceBdt"),
            header = READ_ONLY,
            emptyTitle = "No shifts in the last 7 days",
        ), c, section()))
        add(moduleList("${prefix}_invoices_due", "Invoices due", Icons.Filled.RequestQuote, ListSpec(
            path = "invoices?status=due",
            title = listOf("number"),
            subtitle = listOf("patient.name", "status"),
            trailing = listOf("dueBdt"),
            header = "Take payments and issue credit notes at the web counter.",
            emptyTitle = "Nothing due",
        ), c, section()))
    }
    if (HospitalModule.RECORDS in modules) {
        add(moduleList("${prefix}_duplicates", "Possible duplicates", Icons.Filled.Badge, ListSpec(
            path = "patients/duplicates",
            collection = "pairs",
            title = listOf("a.name"),
            subtitle = listOf("reason", "b.id"),
            trailing = listOf("a.id"),
            header = "Merge from the web console: a merge cannot be undone.",
            emptyTitle = "No likely duplicates",
        ), c, section()))
    }
    if (HospitalModule.BLOOD in modules) {
        add(moduleList("${prefix}_blood_units", "Blood units", Icons.Filled.Bloodtype, ListSpec(
            path = "blood/units",
            collection = "units",
            title = listOf("unitNo"),
            subtitle = listOf("component", "bloodGroup"),
            meta = listOf("expiresAt"),
            trailing = listOf("bloodGroup"),
            header = READ_ONLY,
            emptyTitle = "No units in stock",
        ), c, section()))
        add(moduleList("${prefix}_blood_stock", "Blood stock", Icons.Filled.Inventory, ListSpec(
            path = "blood/stock",
            collection = "stock",
            title = listOf("bloodGroup"),
            subtitle = listOf("component"),
            trailing = listOf("units"),
            emptyTitle = "Nothing issuable",
        ), c, section()))
        add(moduleList("${prefix}_blood_fridges", "Blood storage", Icons.Filled.Kitchen, ListSpec(
            path = "blood/fridges",
            collection = "fridges",
            title = listOf("name"),
            subtitle = listOf("kind"),
            meta = listOf("lastReading.recordedAt"),
            trailing = listOf("lastReading.tempC"),
            header = READ_ONLY,
            emptyTitle = "No blood fridges registered",
        ), c, section()))
        add(moduleList("${prefix}_blood_holds", "Cold-chain holds", Icons.Filled.WarningAmber, ListSpec(
            path = "blood/holds",
            collection = "holds",
            title = listOf("unit.unitNo"),
            subtitle = listOf("fridge.name", "reason"),
            meta = listOf("createdAt"),
            header = READ_ONLY,
            emptyTitle = "No units on hold",
        ), c, section()))
        add(objOf("${prefix}_haemovigilance", "Haemovigilance", Icons.Filled.MonitorHeart, "blood/haemovigilance", c, section(),
            intro = "Transfusion reactions and rates for the period. $READ_ONLY"))
    }
    if (HospitalModule.EQUIPMENT in modules) {
        add(moduleList(
            "${prefix}_equipment",
            "Equipment",
            Icons.Filled.Build,
            ListSpec(
                path = "equipment",
                title = listOf("name"),
                subtitle = listOf("location", "model"),
                meta = listOf("nextServiceDue"),
                header = "Tap an item to report a fault. Service records stay on the web.",
                emptyTitle = "No equipment registered",
            ),
            c,
            section(),
            actions = listOf(reportFaultAction),
        ))
        add(moduleList("${prefix}_equipment_contracts", "Maintenance contracts", Icons.Filled.Description, ListSpec(
            path = "equipment/contracts",
            collection = "contracts",
            title = listOf("equipment.name", "vendor"),
            subtitle = listOf("vendor", "kind"),
            meta = listOf("endsOn"),
            trailing = listOf("costBdt"),
            status = listOf("state"),
            header = READ_ONLY,
            emptyTitle = "No maintenance contracts",
        ), c, section()))
        add(moduleList("${prefix}_equipment_downtime", "Equipment downtime", Icons.Filled.Timer, ListSpec(
            path = "equipment/downtime?days=90",
            title = listOf("name"),
            subtitle = listOf("category", "location"),
            trailing = listOf("downtimeHours"),
            status = listOf("status"),
            header = "Last 90 days: total downtime hours per active item.",
            emptyTitle = "No active equipment",
        ), c, section()))
        add(moduleList("${prefix}_work_orders", "Work orders", Icons.Filled.Engineering, ListSpec(
            path = "work-orders",
            title = listOf("title", "summary"),
            subtitle = listOf("equipment.name", "location"),
            meta = listOf("createdAt"),
            trailing = listOf("priority"),
            header = READ_ONLY,
            emptyTitle = "No open work orders",
        ), c, section()))
    }
    if (HospitalModule.INCIDENTS in modules) {
        add(moduleList("${prefix}_incidents", "Incidents", Icons.Filled.ReportProblem, ListSpec(
            path = "incidents",
            collection = "incidents",
            title = listOf("kind", "summary"),
            subtitle = listOf("location", "reporterName"),
            meta = listOf("occurredAt", "createdAt"),
            trailing = listOf("severity"),
            header = READ_ONLY,
            emptyTitle = "No incidents reported",
        ), c, section()))
    }
    if (HospitalModule.PROCUREMENT in modules) {
        add(moduleList("${prefix}_purchase_orders", "Purchase orders", Icons.Filled.ShoppingCart, ListSpec(
            path = "procurement/orders",
            collection = "orders",
            title = listOf("supplier.name"),
            subtitle = listOf("note"),
            trailing = listOf("totalBdt"),
            header = READ_ONLY,
            emptyTitle = "No purchase orders",
        ), c, section()))
        add(moduleList(
            "${prefix}_requisitions",
            "Requisitions",
            Icons.AutoMirrored.Filled.PlaylistAdd,
            ListSpec(
                path = "procurement/requisitions",
                collection = "requisitions",
                title = listOf("requestedByName"),
                subtitle = listOf("note"),
                meta = listOf("createdAt"),
                header = "Tap a pending requisition to approve or reject it.",
                emptyTitle = "No requisitions",
            ),
            c,
            section(),
            actions = listOf(approveRequisitionAction, rejectRequisitionAction),
        ))
        add(moduleList("${prefix}_stock_counts", "Stock counts", Icons.Filled.Checklist, ListSpec(
            path = "inventory/counts",
            collection = "counts",
            title = listOf("countedByName"),
            subtitle = listOf("note"),
            meta = listOf("createdAt"),
            emptyTitle = "No counts",
        ), c, section()))
        add(moduleList("${prefix}_stock_transfers", "Stock transfers", Icons.AutoMirrored.Filled.CompareArrows, ListSpec(
            path = "inventory/transfers",
            collection = "transfers",
            title = listOf("fromItem.name"),
            subtitle = listOf("toItem.name", "note"),
            meta = listOf("createdAt"),
            trailing = listOf("quantity"),
            header = READ_ONLY,
            emptyTitle = "No stock transfers",
        ), c, section()))
        add(moduleList("${prefix}_controlled_register", "Controlled drugs", Icons.Filled.Inventory, ListSpec(
            path = "inventory/controlled/register",
            collection = "register",
            title = listOf("item.name"),
            subtitle = listOf("item.unit"),
            trailing = listOf("item.onHand"),
            header = READ_ONLY,
            emptyTitle = "No controlled items",
        ), c, section()))
        add(moduleList("${prefix}_supplier_performance", "Supplier performance", Icons.Filled.Checklist, ListSpec(
            path = "procurement/suppliers/performance",
            collection = "suppliers",
            title = listOf("name"),
            subtitle = listOf("fillRatePct", "onTimePct"),
            trailing = listOf("orders"),
            header = "Last 12 months: fill rate and on-time delivery, in %.",
            emptyTitle = "No orders in the period",
        ), c, section()))
        add(objOf("${prefix}_payables", "Supplier payables", Icons.Filled.Payments, "procurement/payables", c, section()))
    }
    if (HospitalModule.LEDGER in modules) {
        add(moduleList("${prefix}_journal", "Journal", Icons.AutoMirrored.Filled.MenuBook, ListSpec(
            path = "ledger/entries",
            collection = "entries",
            title = listOf("memo"),
            subtitle = listOf("postedByName"),
            meta = listOf("entryDate"),
            trailing = listOf("total"),
            emptyTitle = "Nothing posted",
        ), c, section()))
        add(objOf("${prefix}_trial_balance", "Trial balance", Icons.Filled.Balance, "ledger/trial-balance", c, section()))
        add(objOf("${prefix}_receivables", "Receivables", Icons.Filled.RequestQuote, "ledger/receivables", c, section()))
    }
    if (HospitalModule.HR in modules) {
        val today = java.time.LocalDate.now()
        val rosterTo = today.plusDays(14)
        add(moduleList("${prefix}_employees", "Employees", Icons.Filled.Badge, ListSpec(
            path = "hr/employees",
            collection = "employees",
            title = listOf("name"),
            subtitle = listOf("designation", "department"),
            meta = listOf("joinedAt"),
            searchable = true,
            emptyTitle = "No employees",
        ), c, section()))
        add(moduleList(
            "${prefix}_leave_requests",
            "Leave requests",
            Icons.Filled.EventBusy,
            ListSpec(
                path = "hr/leave",
                collection = "requests",
                title = listOf("employee.name"),
                subtitle = listOf("kind", "reason"),
                meta = listOf("fromDate"),
                trailing = listOf("days"),
                header = "Tap a pending request to approve or reject it.",
                emptyTitle = "No leave requests",
            ),
            c,
            section(),
            actions = listOf(approveLeaveAction, rejectLeaveAction),
        ))
        add(moduleList("${prefix}_hr_loans", "Staff loans", Icons.Filled.Payments, ListSpec(
            path = "hr/loans",
            collection = "loans",
            title = listOf("employee.name"),
            subtitle = listOf("kind", "reason"),
            meta = listOf("createdAt"),
            trailing = listOf("principalBdt"),
            header = READ_ONLY,
            emptyTitle = "No staff loans",
        ), c, section()))
        add(moduleList("${prefix}_hr_gratuity", "Gratuity", Icons.Filled.Savings, ListSpec(
            path = "hr/gratuity",
            collection = "employees",
            title = listOf("name"),
            subtitle = listOf("designation"),
            trailing = listOf("earnedBdt", "providedBdt"),
            header = READ_ONLY,
            emptyTitle = "No gratuity records",
        ), c, section()))
        add(moduleList("${prefix}_hr_roster", "Shift roster", Icons.Filled.CalendarMonth, ListSpec(
            path = "hr/roster?from=$today&to=$rosterTo",
            collection = "shifts",
            title = listOf("employee.name"),
            subtitle = listOf("shift", "ward.name"),
            meta = listOf("date"),
            header = "Next 14 days. $READ_ONLY",
            emptyTitle = "No shifts rostered",
        ), c, section()))
        add(moduleList("${prefix}_payroll", "Payroll", Icons.Filled.AccountBalanceWallet, ListSpec(
            path = "hr/payroll/runs",
            collection = "runs",
            title = listOf("period"),
            subtitle = listOf("preparedByName", "approvedByName"),
            trailing = listOf("netBdt"),
            emptyTitle = "No payroll prepared",
        ), c, section()))
    }
}

/** A staff member's own leave, shifts, loans, payslips and tax certificate, in every staff portal. */
fun staffSelfService(c: AppContainer, prefix: String): List<PortalDestination> {
    val d = java.time.LocalDate.now()
    val taxYear = if (d.monthValue >= 7) d.year else d.year - 1
    return listOf(
        moduleList("${prefix}_my_leave", "My leave", Icons.Filled.BeachAccess, ListSpec(
            path = "me/leave",
            collection = "requests",
            title = listOf("kind"),
            subtitle = listOf("reason"),
            meta = listOf("fromDate"),
            trailing = listOf("days"),
            emptyTitle = "No leave requested",
        ), c, "My work"),
        moduleList("${prefix}_my_roster", "My shifts", Icons.Filled.CalendarMonth, ListSpec(
            path = "me/roster",
            collection = "shifts",
            title = listOf("shift"),
            subtitle = listOf("ward.name", "note"),
            meta = listOf("date"),
            emptyTitle = "No upcoming shifts",
        ), c),
        moduleList("${prefix}_my_loans", "My loans", Icons.Filled.Payments, ListSpec(
            path = "me/loans",
            collection = "loans",
            title = listOf("kind"),
            subtitle = listOf("reason"),
            meta = listOf("createdAt"),
            trailing = listOf("principalBdt"),
            emptyTitle = "No loans or advances",
        ), c),
        moduleList("${prefix}_my_payslips", "My payslips", Icons.Filled.Receipt, ListSpec(
            path = "me/payslips",
            collection = "payslips",
            title = listOf("period"),
            subtitle = listOf("grossBdt"),
            trailing = listOf("netBdt"),
            emptyTitle = "No approved payroll yet",
        ), c),
        objOf("${prefix}_my_tax", "My tax certificate", Icons.Filled.Description, "me/tax-certificate?year=$taxYear", c,
            intro = "Salary and tax deducted for $taxYear-${(taxYear + 1) % 100}, from approved payroll. Print it from the web."),
    )
}
