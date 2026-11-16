/**
 * The permission vocabulary, and the named roles that bundle it.
 *
 * This is data, not schema. Adding a role to a facility must never mean adding
 * a value to the UserRole enum and migrating every row that references it —
 * which is exactly what the 7-value enum forced. UserRole stays as identity
 * (which portal you land in); authority lives here.
 *
 * Every permission is `resource:action`. Actions are deliberately few and
 * reused, so a matrix of roles against permissions stays readable:
 *   read · create · update · delete · submit · approve · verify · sign ·
 *   release · cancel · refund · export · administer
 */

export interface PermissionDef {
  key: string;
  domain: string;
  label: string;
  /** Carries clinical or financial authority; subject to separation of duties. */
  sensitive?: boolean;
}

const p = (key: string, domain: string, label: string, sensitive = false): PermissionDef => ({
  key,
  domain,
  label,
  sensitive,
});

export const PERMISSIONS: PermissionDef[] = [
  // ── Patient registry ──────────────────────────────────────────────────────
  p('patient:read', 'Patient registry', 'View patient records'),
  p('patient:create', 'Patient registry', 'Register a patient'),
  p('patient:update', 'Patient registry', 'Correct patient details'),
  p('patient:merge', 'Patient registry', 'Merge duplicate patients', true),
  p('patient:delete', 'Patient registry', 'Delete a patient record', true),
  p('patient:purge', 'Patient registry', 'Permanently purge a patient and their data', true),
  p('patient:export', 'Patient registry', 'Export patient data', true),
  // A record share is a code that lets another facility pull one patient's
  // record in. Issuing, reading and revoking a share are facility-side acts;
  // lookup and import act on a record that belongs to someone else, so they
  // are separated from each other too: a desk can verify a code without
  // being able to write the foreign record into this organisation.
  p('recordshare:read', 'Patient registry', 'List the shares issued for a patient'),
  p('recordshare:create', 'Patient registry', 'Issue a record share code', true),
  p('recordshare:revoke', 'Patient registry', 'Revoke a record share'),
  p('recordshare:lookup', 'Patient registry', "Read another facility's shared record", true),
  p('recordshare:import', 'Patient registry', 'Import a shared record into this facility', true),

  // ── Scheduling ────────────────────────────────────────────────────────────
  p('appointment:read', 'Scheduling', 'View appointments'),
  p('appointment:create', 'Scheduling', 'Book an appointment'),
  p('appointment:update', 'Scheduling', 'Reschedule an appointment'),
  p('appointment:cancel', 'Scheduling', 'Cancel an appointment'),
  p('queue:read', 'Scheduling', 'View the queue'),
  p('queue:checkin', 'Scheduling', 'Check a patient into the queue'),
  p('queue:pause', 'Scheduling', 'Pause and resume the queue'),
  p('availability:manage', 'Scheduling', 'Set working hours and day overrides'),
  p('slot:administer', 'Scheduling', 'Create and remove bookable appointment slots'),
  // The check-in code is the only credential on a public, unauthenticated
  // write endpoint, so handing it out is privileged.
  p('checkin:administer', 'Scheduling', 'Manage a chamber self-check-in code', true),
  p('queue:update', 'Scheduling', 'Call, skip or pause the queue'),

  // ── Clinical ──────────────────────────────────────────────────────────────
  p('encounter:read', 'Clinical', 'View encounters'),
  p('encounter:create', 'Clinical', 'Open an encounter'),
  p('note:read', 'Clinical', 'Read clinical notes'),
  p('note:create', 'Clinical', 'Write a clinical note'),
  p('note:sign', 'Clinical', 'Sign a clinical note', true),
  p('note:amend', 'Clinical', 'Amend a signed note', true),
  p('prescription:read', 'Clinical', 'View prescriptions'),
  p('prescription:create', 'Clinical', 'Draft a prescription', true),
  p('prescription:update', 'Clinical', 'Edit a draft prescription', true),
  // Issuing is what reaches the patient, so it is separate from drafting:
  // a facility can let someone prepare a prescription without releasing it.
  p('prescription:issue', 'Clinical', 'Issue a prescription to the patient', true),
  p('prescription:void', 'Clinical', 'Void an issued prescription', true),
  p('prescription:resend', 'Clinical', 'Re-send a prescription to the patient'),
  p('refill:read', 'Clinical', 'View refill requests'),
  p('refill:approve', 'Clinical', 'Approve or decline a refill', true),
  p('referral:read', 'Clinical', 'View referral letters'),
  p('consent:read', 'Clinical', 'View consent records'),
  p('consent:create', 'Clinical', 'Record a consent'),
  p('certificate:read', 'Clinical', 'View medical certificates'),
  p('vitals:read', 'Clinical', 'View vital signs and alerts'),
  p('vitals:create', 'Clinical', 'Record vital signs'),
  p('referral:create', 'Clinical', 'Write a referral letter'),
  p('certificate:create', 'Clinical', 'Issue a medical certificate', true),

  // ── Admissions ────────────────────────────────────────────────────────────
  p('ward:read', 'Admissions', 'View wards and beds'),
  p('ward:administer', 'Admissions', 'Configure departments, wards and beds'),
  p('bed:update', 'Admissions', 'Change a bed status'),
  p('admission:read', 'Admissions', 'View admissions'),
  p('admission:create', 'Admissions', 'Admit a patient', true),
  p('admission:transfer', 'Admissions', 'Move a patient between beds', true),
  p('admission:discharge', 'Admissions', 'Discharge a patient', true),

  // ── Laboratory ────────────────────────────────────────────────────────────
  p('labtest:read', 'Laboratory', 'View the test catalogue'),
  p('labtest:administer', 'Laboratory', 'Maintain tests and reference ranges', true),
  p('laborder:read', 'Laboratory', 'View lab orders'),
  p('laborder:create', 'Laboratory', 'Order a test'),
  p('laborder:update', 'Laboratory', 'Change an order\u2019s status'),
  p('specimen:collect', 'Laboratory', 'Collect and label a specimen'),
  p('worklist:read', 'Laboratory', 'View the bench worklist'),
  p('specimen:receive', 'Laboratory', 'Receive, accept or reject a specimen'),
  p('result:read', 'Laboratory', 'Read results'),
  p('result:enter', 'Laboratory', 'Enter or import results'),
  p('result:verify', 'Laboratory', 'Technically validate results', true),
  p('result:release', 'Laboratory', 'Release a report to recipients', true),
  p('result:amend', 'Laboratory', 'Issue a corrected report', true),
  p('labqc:read', 'Laboratory', 'View quality control'),
  p('labqc:record', 'Laboratory', 'Record QC, calibration and reagent lots'),

  // ── Radiology ─────────────────────────────────────────────────────────────
  p('imaging:read', 'Radiology', 'View imaging orders and reports'),
  p('imaging:create', 'Radiology', 'Order imaging'),
  p('imaging:perform', 'Radiology', 'Record that a study was performed'),
  p('imaging:report', 'Radiology', 'Write an imaging report'),
  p('imaging:sign', 'Radiology', 'Sign and release an imaging report', true),

  // ── Pharmacy ──────────────────────────────────────────────────────────────
  p('pharmacy:read', 'Pharmacy', 'View the dispensing queue'),
  p('pharmacy:dispense', 'Pharmacy', 'Dispense against a prescription', true),
  p('medicine:administer', 'Pharmacy', 'Maintain the medicine catalogue'),
  p('medication:administer_dose', 'Pharmacy', 'Record a dose given to a patient', true),

  // ── Inventory and procurement ─────────────────────────────────────────────
  p('inventory:read', 'Inventory', 'View stock'),
  p('inventory:adjust', 'Inventory', 'Adjust stock', true),
  p('inventory:transfer', 'Inventory', 'Transfer stock between locations'),
  // Adjusting a count is a stock movement; adding or removing the item
  // itself changes what the facility stocks at all, which a storekeeper
  // counting shelves has no reason to do.
  p('inventory:administer', 'Inventory', 'Add and remove stock items', true),
  p('stockcount:submit', 'Inventory', 'Submit a physical count'),
  p('stockcount:approve', 'Inventory', 'Approve a count variance', true),
  p('requisition:create', 'Procurement', 'Raise a purchase requisition'),
  p('requisition:approve', 'Procurement', 'Approve a requisition', true),
  p('purchaseorder:create', 'Procurement', 'Issue a purchase order', true),
  p('goodsreceipt:create', 'Procurement', 'Receive goods'),
  p('supplier:administer', 'Procurement', 'Maintain suppliers'),

  // ── Billing and finance ───────────────────────────────────────────────────
  p('invoice:read', 'Billing', 'View invoices'),
  p('invoice:create', 'Billing', 'Raise an invoice'),
  p('payment:record', 'Billing', 'Take a payment'),
  p('payment:refund', 'Billing', 'Refund a payment', true),
  p('invoice:void', 'Billing', 'Void or credit an invoice', true),
  p('discount:approve', 'Billing', 'Approve a discount beyond the limit', true),
  p('cashiershift:operate', 'Billing', 'Open and close a cashier shift'),
  p('cashiershift:reconcile', 'Billing', 'Reconcile a cashier shift', true),
  p('pricelist:read', 'Billing', 'View the service catalogue and prices'),
  p('pricelist:administer', 'Billing', 'Maintain price lists', true),
  p('ledger:read', 'Finance', 'View the general ledger'),
  p('ledger:post', 'Finance', 'Post a journal entry', true),
  p('fiscalperiod:close', 'Finance', 'Close an accounting period', true),

  // ── Human resources ──────────────────────────────────────────────────────
  p('employee:read', 'Human resources', 'View employee records', true),
  p('employee:administer', 'Human resources', 'Maintain employee records', true),
  p('attendance:read', 'Human resources', 'View attendance'),
  p('attendance:update', 'Human resources', 'Correct attendance'),
  p('leave:submit', 'Human resources', 'Request leave'),
  p('leave:approve', 'Human resources', 'Approve leave', true),
  p('payroll:run', 'Human resources', 'Run payroll', true),
  p('payroll:approve', 'Human resources', 'Approve payroll', true),

  // ── Operating theatre ─────────────────────────────────────────────────────
  p('theatre:read', 'Theatre', 'View the theatre schedule'),
  p('theatre:schedule', 'Theatre', 'Book, move and cancel operations'),
  p('theatre:checklist', 'Theatre', 'Complete the surgical safety checklist and run a case'),
  p('theatre:administer', 'Theatre', 'Maintain operating theatres'),

  // ── Operations ────────────────────────────────────────────────────────────
  p('equipment:read', 'Operations', 'View equipment and assets'),
  p('equipment:administer', 'Operations', 'Maintain equipment and service records'),
  p('incident:create', 'Operations', 'Report an incident'),
  p('incident:review', 'Operations', 'Review an incident', true),
  p('blood:read', 'Blood bank', 'View blood stock and donors'),
  p('blood:administer', 'Blood bank', 'Maintain donors and components', true),
  p('blood:release', 'Blood bank', 'Release a unit for transfusion', true),

  // ── Platform and administration ───────────────────────────────────────────
  p('org:read', 'Administration', 'View organisation settings'),
  // A chamber is a doctor's consulting room — facility structure, but not a
  // ward, so it is not ward:administer.
  p('content:read', 'Administration', 'View CMS content and its history'),
  p('content:administer', 'Administration', 'Edit and revert CMS content'),
  p('chamber:read', 'Administration', 'View chambers'),
  p('chamber:administer', 'Administration', 'Create and remove chambers'),
  p('org:administer', 'Administration', 'Change organisation settings', true),
  p('user:read', 'Administration', 'View users'),
  p('user:administer', 'Administration', 'Create and disable users', true),
  p('role:administer', 'Administration', 'Change roles and permissions', true),
  p('assistant:read', 'Administration', "View a clinician's linked assistants"),
  p('assistant:administer', 'Administration', 'Invite and revoke assistants', true),
  p('review:read', 'Administration', 'View patient reviews awaiting moderation'),
  p('review:moderate', 'Administration', 'Publish, hide or reply to a review', true),
  p('audit:read', 'Administration', 'Read the audit trail', true),
  // Separate from report:export: a compliance reviewer may be allowed to
  // read the trail in place without being allowed to extract it, and the
  // roles that export financial reports are not the roles that export this.
  p('audit:export', 'Administration', 'Export the audit trail', true),
  p('intake:read', 'Clinical', 'Read a patient-submitted intake form'),
  p('intake:review', 'Clinical', 'Mark an intake form reviewed'),
  p('vaccination:read', 'Clinical', 'View the immunisation register'),
  // Extraction turns an uploaded report image into clinical values. Running
  // the model is separated from reading the result because each run is a
  // vision inference over a full page, and from correcting it because a
  // corrected value becomes the clinical record.
  p('extraction:read', 'Clinical', 'Read values extracted from a report'),
  p('extraction:run', 'Clinical', 'Run extraction over a report'),
  p('extraction:correct', 'Clinical', 'Correct an extracted value', true),
  p('message:read', 'Operations', 'Read patient message threads', true),
  p('message:reply', 'Operations', 'Reply in a patient message thread', true),
  p('report:read', 'Reporting', 'View dashboards and reports'),
  p('report:export', 'Reporting', 'Export reports', true),
  p('integration:administer', 'Integrations', 'Configure integrations', true),
  // Read-only FHIR R4 for an outside system (an EHR, a ministry feed). Held by
  // no identity preset: a clinic grants it to the account that system uses.
  p('interop:read', 'Integrations', 'Read records over FHIR', true),
  p('platform:administer', 'Platform', 'Operate the platform across tenants', true),
];

export const PERMISSION_KEYS = PERMISSIONS.map((x) => x.key);
