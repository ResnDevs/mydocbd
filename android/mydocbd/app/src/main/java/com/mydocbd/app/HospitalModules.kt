package com.mydocbd.app

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.ui.graphics.vector.ImageVector
import com.mydocbd.data.AppContainer
import com.mydocbd.navigation.PortalDestination
import com.mydocbd.ui.ListSpec
import com.mydocbd.ui.RemoteListScreen
import com.mydocbd.ui.RemoteObjectScreen

/**
 * The hospital modules built on the web since 2026-11-03 — equipment, radiology,
 * the ledger, HR and payroll, the blood bank, the theatre, critical care and
 * procurement — read on the phone through the same list and object engines as
 * the rest of the app. They are read-only here: every action (booking a theatre,
 * approving payroll, releasing blood, answering an escalation) stays on the web,
 * where the forms, the two-person rules and their confirmations live.
 *
 * Each list is gated by the server, not by this file: a portal shows the entry,
 * and someone without the permission sees the server's refusal, not a blank.
 */

enum class HospitalModule { EQUIPMENT, IMAGING, LEDGER, HR, BLOOD, THEATRE, CRITICAL_CARE, PROCUREMENT, CASHIER, RECORDS }

private fun moduleList(route: String, label: String, icon: ImageVector, spec: ListSpec, c: AppContainer, section: String? = null) =
    PortalDestination(route, label, icon, section, showInBottomNav = false) { RemoteListScreen(spec, c.dynamic::get) }

private fun objOf(route: String, label: String, icon: ImageVector, path: String, c: AppContainer, section: String? = null, intro: String? = null) =
    PortalDestination(route, label, icon, section, showInBottomNav = false) { RemoteObjectScreen(path, c.dynamic::get, intro = intro) }

private const val READ_ONLY = "Read-only on the phone; act on the web."

fun hospitalModules(c: AppContainer, prefix: String, modules: Set<HospitalModule>): List<PortalDestination> = buildList {
    var first = true
    fun section(): String? = if (first) { first = false; "Hospital" } else null

    if (HospitalModule.CRITICAL_CARE in modules) {
        add(moduleList("${prefix}_critical_board", "Critical care board", Icons.Filled.MonitorHeart, ListSpec(
            path = "observations/board",
            collection = "patients",
            title = listOf("patient.name"),
            subtitle = listOf("ward", "bed"),
            meta = listOf("latest.recordedAt"),
            trailing = listOf("latest.news2"),
            status = listOf("latest.risk"),
            header = "Ranked by the latest NEWS2. $READ_ONLY",
            emptyTitle = "Nobody in ICU, CCU or HDU",
        ), c, section()))
        add(moduleList("${prefix}_escalations", "Escalations", Icons.Filled.NotificationImportant, ListSpec(
            path = "observations/escalations",
            collection = "escalations",
            title = listOf("patient.name"),
            subtitle = listOf("ward", "bed"),
            meta = listOf("createdAt"),
            trailing = listOf("news2"),
            status = listOf("risk"),
            header = "Waiting for a clinician's answer. Answer on the web.",
            emptyTitle = "No escalation waiting",
        ), c, section()))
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
    }
    if (HospitalModule.EQUIPMENT in modules) {
        add(moduleList("${prefix}_equipment", "Equipment", Icons.Filled.Build, ListSpec(
            path = "equipment",
            title = listOf("name"),
            subtitle = listOf("location", "model"),
            meta = listOf("nextServiceDue"),
            header = READ_ONLY,
            emptyTitle = "No equipment registered",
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
        add(moduleList("${prefix}_requisitions", "Requisitions", Icons.Filled.PlaylistAdd, ListSpec(
            path = "procurement/requisitions",
            collection = "requisitions",
            title = listOf("requestedByName"),
            subtitle = listOf("note"),
            meta = listOf("createdAt"),
            emptyTitle = "No requisitions",
        ), c, section()))
        add(moduleList("${prefix}_stock_counts", "Stock counts", Icons.Filled.Checklist, ListSpec(
            path = "inventory/counts",
            collection = "counts",
            title = listOf("countedByName"),
            subtitle = listOf("note"),
            meta = listOf("createdAt"),
            emptyTitle = "No counts",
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
        add(moduleList("${prefix}_journal", "Journal", Icons.Filled.MenuBook, ListSpec(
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
        add(moduleList("${prefix}_employees", "Employees", Icons.Filled.Badge, ListSpec(
            path = "hr/employees",
            collection = "employees",
            title = listOf("name"),
            subtitle = listOf("designation", "department"),
            meta = listOf("joinedAt"),
            searchable = true,
            emptyTitle = "No employees",
        ), c, section()))
        add(moduleList("${prefix}_leave_requests", "Leave requests", Icons.Filled.EventBusy, ListSpec(
            path = "hr/leave",
            collection = "requests",
            title = listOf("employee.name"),
            subtitle = listOf("kind", "reason"),
            meta = listOf("fromDate"),
            trailing = listOf("days"),
            emptyTitle = "No leave requests",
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

/** A staff member's own leave, payslips and tax certificate, in every staff portal. */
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
