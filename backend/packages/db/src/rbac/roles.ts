/**
 * Preset roles, one per job title the spec names.
 *
 * These are seeded rows, not enum values — a facility can clone or edit them,
 * and adding one is an insert rather than a migration. `baseRole` says which
 * portal a holder lands in when this is their identity role; several titles
 * share a portal, which is the point: a Lab Verifier and a Lab Technician both
 * work the bench, and differ only in holding `result:verify`.
 *
 * Permissions are composed from bundles so that the difference between two
 * neighbouring titles is visible on one line.
 */
import { PERMISSION_KEYS } from './catalog.js';

export interface RoleDef {
  slug: string;
  name: string;
  description: string;
  baseRole: 'doctor' | 'assistant' | 'admin' | 'patient' | 'org_owner' | 'backend_admin' | 'lab_tech' | null;
  permissions: string[];
}

/* ── Bundles ──────────────────────────────────────────────────────────────── */

const VIEW_PATIENTS = ['patient:read', 'encounter:read', 'note:read', 'prescription:read', 'result:read'];
const FRONT_DESK = [
  'patient:read', 'patient:create', 'patient:update',
  'appointment:read', 'appointment:create', 'appointment:update', 'appointment:cancel',
  'queue:read', 'invoice:read', 'invoice:create', 'payment:record',
];
/**
 * Writing a prescription is doctor authority, not administrative authority, so
 * it is a separate bundle rather than part of CLINICIAN — which admin inherits.
 * Voiding and re-sending are shared with admin, matching the tiers the routes
 * had before: create/update/issue were doctor-only, void/resend were not.
 */
const PRESCRIBING = [
  'prescription:create', 'prescription:update', 'prescription:issue',
  'prescription:void', 'prescription:resend',
];

const CLINICIAN = [ 'refill:read', 'refill:approve', 'referral:read', 'consent:read', 'consent:create', 'certificate:read', 'patient:create', 'patient:update', 'vitals:read',
  ...VIEW_PATIENTS,
  'encounter:create', 'note:create', 'note:sign', 'vitals:create',
  'referral:create', 'certificate:create',
  'laborder:read', 'laborder:create', 'laborder:update', 'labtest:read',
  'imaging:read', 'imaging:create',
  'appointment:read', 'queue:read', 'queue:update', 'report:read',
];
const NURSING = [
  ...VIEW_PATIENTS, 'vitals:create', 'note:create', 'intake:read',
  'ward:read', 'admission:read', 'bed:update',
  'medication:administer_dose', 'specimen:collect',
];
const BENCH = [
  'patient:read', 'labtest:read', 'laborder:read', 'worklist:read',
  'specimen:receive', 'result:read', 'result:enter',
  'labqc:read', 'labqc:record', 'report:read',
];
const STORES = ['inventory:read', 'inventory:transfer', 'stockcount:submit', 'equipment:read'];
const CASHIER = ['invoice:read', 'invoice:create', 'payment:record', 'cashiershift:operate', 'report:read'];
const FINANCE_VIEW = ['invoice:read', 'ledger:read', 'report:read', 'report:export'];
const ORG_ADMIN = [
  'org:read', 'org:administer', 'user:read', 'user:administer', 'role:administer',
  'audit:read', 'audit:export', 'report:read', 'report:export',
];

/**
 * Authority the platform superuser is deliberately denied.
 *
 * backend_admin holds everything the platform can do, but operating the
 * platform is not the same as operating a clinic. Each of these was enforced
 * before by a route whose role tier simply omitted 'admin', so the superuser
 * clause in requireRole never admitted backend_admin; moving to permissions
 * would have granted them silently.
 */
const PLATFORM_WITHHELD = new Set([
  'result:verify', // signing out a patient's result is clinical authority
  'queue:checkin', // checking a patient in is the desk's job
  'queue:pause', // a doctor pauses their own queue
  'theatre:checklist', // the surgical safety checklist is the theatre team's, at the table
  // Prescribing is doctor authority. These three routes were requireRole
  // ('doctor') — no 'admin' in the tier, so the superuser clause never admitted
  // the platform account. void and resend are not listed: their tiers did
  // include 'admin', and the handler's own DoctorProfile lookup refuses the
  // platform account there anyway.
  'prescription:create',
  'prescription:update',
  'prescription:issue',
]);

/**
 * What a platform account holds: everything except the clinical acts above.
 * Both the backend_admin identity and the System Owner job preset use this, so
 * the withholding cannot be undone by granting the job role -- which it could,
 * until this was shared: System Owner spread PERMISSION_KEYS whole and handed
 * out prescribing and result verification that backend_admin withholds.
 */
const PLATFORM_SUPERUSER = [
  'platform:administer',
  ...PERMISSION_KEYS.filter((k) => k !== 'platform:administer' && !PLATFORM_WITHHELD.has(k)),
];

const r = (
  slug: string,
  name: string,
  baseRole: RoleDef['baseRole'],
  description: string,
  permissions: string[],
): RoleDef => ({ slug, name, baseRole, description, permissions: [...new Set(permissions)] });

/* ── Roles ────────────────────────────────────────────────────────────────── */

export const PRESET_ROLES: RoleDef[] = [
  // Executive and system administration
  r('system_owner', 'System Owner', 'backend_admin', 'Platform operator across all tenants.', PLATFORM_SUPERUSER),
  r('hospital_director', 'Hospital Director', 'org_owner', 'Accountable for the facility.', [...ORG_ADMIN, ...FINANCE_VIEW, ...VIEW_PATIENTS, 'ward:read', 'admission:read']),
  r('ceo', 'CEO', 'org_owner', 'Executive oversight, reporting only.', [...FINANCE_VIEW, 'org:read', 'report:read', 'report:export']),
  r('medical_director', 'Medical Director', 'admin', 'Clinical governance.', [...CLINICIAN, 'note:amend', 'result:verify', 'incident:review', 'audit:read']),
  r('operations_manager', 'Operations Manager', 'admin', 'Day-to-day operations.', ['ward:read', 'ward:administer', 'admission:read', ...STORES, 'equipment:administer', 'report:read']),
  r('super_administrator', 'Super Administrator', 'admin', 'Full administrative authority in one facility.', [...ORG_ADMIN, ...FRONT_DESK, 'assistant:read', 'assistant:administer', 'ward:administer', 'chamber:read', 'chamber:administer', 'content:read', 'content:administer', 'integration:administer']),
  r('system_administrator', 'System Administrator', 'admin', 'User and configuration administration.', [...ORG_ADMIN, 'integration:administer', 'assistant:read', 'assistant:administer']),
  r('it_support', 'IT Support', 'admin', 'Technical support without clinical access.', ['user:read', 'org:read', 'integration:administer', 'report:read']),
  r('security_auditor', 'Security Auditor', 'admin', 'Reads the audit trail, changes nothing.', ['audit:read', 'audit:export', 'user:read', 'org:read', 'report:read', 'report:export']),

  // Patient services
  r('receptionist', 'Receptionist', 'assistant', 'Front desk registration and booking.', [...FRONT_DESK, 'queue:checkin']),
  r('registration_officer', 'Registration Officer', 'assistant', 'Patient registration and identity.', [...FRONT_DESK, 'patient:merge', 'queue:checkin']),
  r('appointment_manager', 'Appointment Manager', 'assistant', 'Owns the appointment book.', ['patient:read', 'appointment:read', 'appointment:create', 'appointment:update', 'appointment:cancel', 'slot:administer', 'report:read']),
  r('queue_manager', 'Queue Manager', 'assistant', 'Runs the waiting room.', ['patient:read', 'queue:read', 'queue:update', 'queue:checkin', 'appointment:read']),
  r('call_center_operator', 'Call Centre Operator', 'assistant', 'Telephone booking and enquiries.', ['patient:read', 'patient:create', 'appointment:read', 'appointment:create', 'appointment:cancel']),
  r('patient_relations_officer', 'Patient Relations Officer', 'assistant', 'Complaints and feedback.', ['patient:read', 'incident:create', 'report:read']),
  r('medical_records_officer', 'Medical Records Officer', 'assistant', 'Custodian of the record.', [...VIEW_PATIENTS, 'intake:read', 'extraction:read', 'recordshare:read', 'recordshare:create', 'recordshare:revoke', 'recordshare:lookup', 'patient:update', 'patient:merge', 'patient:export', 'audit:read']),

  // Clinical care
  r('physician', 'Physician', 'doctor', 'Outpatient and inpatient care.', CLINICIAN),
  r('specialist', 'Specialist', 'doctor', 'Specialty consultation.', CLINICIAN),
  r('consultant', 'Consultant', 'doctor', 'Senior consultation and sign-off.', [...PRESCRIBING, ...CLINICIAN, 'note:amend']),
  r('surgeon', 'Surgeon', 'doctor', 'Operative care.', [...PRESCRIBING, ...CLINICIAN, 'admission:create', 'admission:discharge', 'theatre:read', 'theatre:schedule', 'theatre:checklist']),
  r('medical_officer', 'Medical Officer', 'doctor', 'Ward and clinic duties.', [...PRESCRIBING, ...CLINICIAN, 'admission:read']),
  r('duty_doctor', 'Duty Doctor', 'doctor', 'On-shift cover.', [...PRESCRIBING, ...CLINICIAN, 'admission:read', 'admission:create']),
  r('head_nurse', 'Head Nurse', 'assistant', 'Leads the nursing team.', [...NURSING, 'admission:create', 'admission:transfer', 'leave:approve']),
  r('nurse_supervisor', 'Nurse Supervisor', 'assistant', 'Supervises a shift.', [...NURSING, 'admission:transfer', 'attendance:read']),
  r('ward_nurse', 'Ward Nurse', 'assistant', 'Bedside care.', NURSING),
  r('nursing_assistant', 'Nursing Assistant', 'assistant', 'Supports nursing care.', ['patient:read', 'vitals:create', 'ward:read', 'admission:read']),
  r('emergency_physician', 'Emergency Physician', 'doctor', 'Emergency assessment and orders.', [...PRESCRIBING, ...CLINICIAN, 'admission:create', 'admission:discharge']),
  r('emergency_nurse', 'Emergency Nurse', 'assistant', 'Triage and emergency nursing.', [...NURSING, 'admission:create']),
  r('icu_staff', 'ICU Staff', 'assistant', 'Intensive care observations.', [...NURSING, 'admission:transfer']),

  // Hospital operations
  r('admission_officer', 'Admission Officer', 'assistant', 'Processes admissions.', ['patient:read', 'ward:read', 'admission:read', 'admission:create', 'invoice:create']),
  r('discharge_officer', 'Discharge Officer', 'assistant', 'Processes discharges.', ['patient:read', 'admission:read', 'admission:discharge', 'invoice:read']),
  r('bed_manager', 'Bed Manager', 'assistant', 'Allocates beds.', ['ward:read', 'bed:update', 'admission:read', 'admission:transfer']),
  r('ward_manager', 'Ward Manager', 'assistant', 'Runs a ward.', ['ward:read', 'ward:administer', 'bed:update', 'admission:read', 'report:read']),
  r('ot_manager', 'Operation Theatre Manager', 'assistant', 'Theatre scheduling and resources.', ['ward:read', 'admission:read', 'equipment:read', 'report:read', 'patient:read', 'theatre:read', 'theatre:schedule', 'theatre:administer']),
  r('ot_nurse', 'OT Nurse', 'assistant', 'Perioperative nursing.', [...NURSING, 'equipment:read', 'theatre:read', 'theatre:checklist']),
  r('ambulance_operator', 'Ambulance Operator', 'assistant', 'Transport dispatch.', ['patient:read', 'equipment:read']),
  r('housekeeping_supervisor', 'Housekeeping Supervisor', 'assistant', 'Cleaning and bed turnaround.', ['ward:read', 'bed:update']),
  r('maintenance_officer', 'Maintenance Officer', 'assistant', 'Facility maintenance.', ['equipment:read', 'equipment:administer', 'incident:create']),

  // Laboratory and imaging
  r('laboratory_director', 'Laboratory Director', 'lab_tech', 'Accountable for the laboratory.', [...BENCH, 'labtest:administer', 'result:verify', 'result:release', 'result:amend', 'report:export', 'audit:read']),
  r('pathologist', 'Pathologist', 'lab_tech', 'Clinical verification and sign-out.', [...BENCH, 'result:verify', 'result:release', 'result:amend']),
  r('microbiologist', 'Microbiologist', 'lab_tech', 'Culture and sensitivity.', [...BENCH, 'result:verify']),
  r('biochemist', 'Biochemist', 'lab_tech', 'Clinical chemistry.', [...BENCH, 'result:verify']),
  r('lab_technologist', 'Lab Technologist', 'lab_tech', 'Senior bench work.', [...BENCH, 'labtest:read']),
  r('lab_technician', 'Lab Technician', 'lab_tech', 'Bench work and result entry.', BENCH),
  r('phlebotomist', 'Phlebotomist', 'assistant', 'Draws blood.', ['patient:read', 'laborder:read', 'specimen:collect']),
  r('specimen_collector', 'Specimen Collector', 'assistant', 'Collects and labels specimens.', ['patient:read', 'laborder:read', 'specimen:collect']),
  r('lab_receptionist', 'Lab Receptionist', 'assistant', 'Laboratory front desk.', [...FRONT_DESK, 'laborder:read', 'laborder:create']),
  r('lab_verifier', 'Lab Verifier', 'lab_tech', 'Holds verification authority only.', [...BENCH, 'result:verify', 'result:release']),
  r('radiologist', 'Radiologist', 'doctor', 'Reports and signs imaging.', ['patient:read', 'imaging:read', 'imaging:report', 'imaging:sign', 'report:read']),
  r('radiology_technician', 'Radiology Technician', 'assistant', 'Performs studies.', ['patient:read', 'imaging:read', 'imaging:perform']),

  // Pharmacy and supply chain
  r('chief_pharmacist', 'Chief Pharmacist', 'assistant', 'Leads the pharmacy.', ['pharmacy:read', 'pharmacy:dispense', 'medicine:administer', 'inventory:read', 'inventory:adjust', 'inventory:administer', 'requisition:create', 'report:read']),
  r('pharmacist', 'Pharmacist', 'assistant', 'Reviews and dispenses.', ['pharmacy:read', 'pharmacy:dispense', 'prescription:read', 'inventory:read']),
  r('pharmacy_assistant', 'Pharmacy Assistant', 'assistant', 'Supports dispensing.', ['pharmacy:read', 'prescription:read', 'inventory:read']),
  r('dispenser', 'Dispenser', 'assistant', 'Hands out dispensed medicine.', ['pharmacy:read', 'pharmacy:dispense']),
  r('inventory_manager', 'Inventory Manager', 'assistant', 'Owns stock accuracy.', [...STORES, 'inventory:adjust', 'inventory:administer', 'stockcount:approve', 'requisition:create']),
  r('storekeeper', 'Storekeeper', 'assistant', 'Runs a store location.', [...STORES, 'goodsreceipt:create']),
  r('stock_controller', 'Stock Controller', 'assistant', 'Counts and reconciles stock.', [...STORES, 'stockcount:submit']),
  r('warehouse_officer', 'Warehouse Officer', 'assistant', 'Central warehouse.', [...STORES, 'goodsreceipt:create']),
  r('procurement_manager', 'Procurement Manager', 'admin', 'Owns purchasing.', ['requisition:create', 'requisition:approve', 'purchaseorder:create', 'supplier:administer', 'inventory:read', 'report:read']),
  r('purchase_officer', 'Purchase Officer', 'assistant', 'Raises and chases orders.', ['requisition:create', 'purchaseorder:create', 'goodsreceipt:create', 'inventory:read']),
  r('supplier_manager', 'Supplier Manager', 'assistant', 'Supplier relationships.', ['supplier:administer', 'inventory:read', 'report:read']),
  r('biomedical_engineer', 'Biomedical Engineer', 'assistant', 'Equipment and calibration.', ['equipment:read', 'equipment:administer', 'labqc:record']),

  // Finance and administration
  r('cfo', 'CFO', 'admin', 'Owns the financial position.', [...FINANCE_VIEW, 'ledger:post', 'fiscalperiod:close', 'payment:refund', 'discount:approve', 'pricelist:administer']),
  r('accountant', 'Accountant', 'admin', 'Maintains the ledger.', [...FINANCE_VIEW, 'ledger:post', 'cashiershift:reconcile']),
  r('accounts_officer', 'Accounts Officer', 'assistant', 'Day-to-day accounting.', [...FINANCE_VIEW, 'invoice:create', 'payment:record']),
  r('cashier', 'Cashier', 'assistant', 'Takes payment at the counter.', CASHIER),
  r('billing_officer', 'Billing Officer', 'assistant', 'Prepares and corrects bills.', ['invoice:read', 'invoice:create', 'payment:record', 'invoice:void', 'report:read']),
  r('refund_approver', 'Refund Approver', 'admin', 'Approves refunds only.', ['invoice:read', 'payment:refund', 'report:read']),
  r('hr_manager', 'HR Manager', 'admin', 'Owns people operations.', ['employee:read', 'employee:administer', 'attendance:read', 'attendance:update', 'leave:approve', 'payroll:run', 'payroll:approve']),
  r('hr_officer', 'HR Officer', 'assistant', 'Day-to-day HR.', ['employee:read', 'attendance:read', 'attendance:update', 'leave:submit']),
  r('recruiter', 'Recruiter', 'assistant', 'Hiring pipeline.', ['employee:read']),
  r('payroll_officer', 'Payroll Officer', 'assistant', 'Prepares payroll.', ['employee:read', 'attendance:read', 'payroll:run']),
  r('attendance_manager', 'Attendance Manager', 'assistant', 'Rosters and attendance.', ['attendance:read', 'attendance:update', 'employee:read']),
  r('quality_manager', 'Quality Manager', 'admin', 'Quality assurance.', ['labqc:read', 'incident:review', 'audit:read', 'report:read', 'report:export']),
  r('infection_control_officer', 'Infection Control Officer', 'admin', 'Infection prevention.', ['ward:read', 'admission:read', 'incident:create', 'incident:review', 'report:read']),
  r('internal_auditor', 'Internal Auditor', 'admin', 'Independent assurance.', ['audit:read', 'audit:export', ...FINANCE_VIEW, 'inventory:read']),

  // Blood bank - safety-critical, so release authority is separate from handling
  r('blood_bank_officer', 'Blood Bank Officer', 'assistant', 'Runs the blood bank: donors, components, storage.', ['patient:read', 'blood:read', 'blood:administer', 'inventory:read', 'report:read']),
  r('blood_bank_technician', 'Blood Bank Technician', 'lab_tech', 'Grouping, screening and compatibility testing.', ['patient:read', 'blood:read', 'labtest:read', 'result:enter', 'result:read', 'labqc:record']),
  r('transfusion_officer', 'Transfusion Officer', 'doctor', 'Authorises release of a unit for transfusion.', ['patient:read', 'blood:read', 'blood:release', 'result:read']),

  // External users
  r('referring_physician', 'Referring Physician', 'doctor', 'Sees only their referred patients results.', ['patient:read', 'laborder:read', 'result:read', 'imaging:read']),
  r('corporate_client', 'Corporate Client', 'patient', 'Corporate account holder.', ['invoice:read', 'report:read']),
  r('insurance_officer', 'Insurance Officer', 'patient', 'Claims and pre-authorisation.', ['patient:read', 'invoice:read', 'report:read']),
  r('interop_client', 'Interoperability Client', null, 'The account an outside system uses to read records over FHIR; nothing else.', ['interop:read']),
  r('patient_portal_user', 'Patient Portal User', 'patient', 'A patient using their own portal; access is identity-scoped, not permission-based.', []),
];


/**
 * The seven identity roles the codebase already has. Seeded so that a legacy
 * login resolves to a permission set even before any grant exists, and kept
 * deliberately wide: these must be a superset of what requireRole allows today,
 * because narrowing them would revoke access that currently works.
 */
export const LEGACY_ROLE_PRESETS: Record<string, string[]> = {
  // Everything except clinical verification. The lab handler used to exclude
  // backend_admin from verifying by checking the role enum directly, which also
  // made a granted Pathologist role unusable. Removing that check moved the
  // decision here, where it belongs: operating the platform is not authority to
  // sign out a patient's result.
  backend_admin: PLATFORM_SUPERUSER,
  org_owner: [
    'pricelist:read', 'pricelist:administer', 'invoice:void',
    'inventory:read', 'inventory:adjust', 'inventory:administer', 'inventory:transfer',
    ...ORG_ADMIN, ...FINANCE_VIEW, ...VIEW_PATIENTS,
    'chamber:read', 'chamber:administer', 'integration:administer', 'patient:export',
    'ward:read', 'ward:administer', 'bed:update',
    'admission:read', 'admission:create', 'admission:transfer', 'admission:discharge',
    ...FRONT_DESK, 'queue:checkin',
    'vitals:read', 'pharmacy:read',
    'labtest:read', 'laborder:read', 'worklist:read', 'labqc:read',
    'imaging:read', 'blood:read', 'theatre:read', 'equipment:read',
    'employee:read', 'attendance:read', 'cashiershift:reconcile', 'incident:create',
  ],
  admin: [ 'theatre:read', 'theatre:schedule', 'theatre:administer', 'recordshare:read', 'recordshare:create', 'recordshare:revoke', 'recordshare:lookup', 'recordshare:import', 'intake:read', 'intake:review', 'vaccination:read', 'extraction:read', 'extraction:run', 'extraction:correct', 'message:read', 'message:reply', 'review:read', 'review:moderate', 'content:read', 'content:administer', 'blood:read', 'blood:administer', 'chamber:read', 'chamber:administer', 'patient:export', 'medicine:administer','prescription:void', 'prescription:resend',  'slot:administer', 'checkin:administer', 'patient:delete', 'patient:purge','pricelist:read', 'pricelist:administer', 'invoice:void', ...ORG_ADMIN, ...FRONT_DESK, ...CLINICIAN, ...BENCH, ...CASHIER, ...STORES, 'ward:read', 'ward:administer', 'bed:update', 'admission:read', 'admission:create', 'admission:transfer', 'admission:discharge', 'result:verify', 'result:release', 'labtest:administer', 'integration:administer', 'pharmacy:read', 'pharmacy:dispense', 'inventory:adjust', 'inventory:administer', 'assistant:read', 'assistant:administer'],
  doctor: [ 'chamber:read', 'recordshare:read', 'recordshare:create', 'recordshare:revoke', 'recordshare:lookup', 'recordshare:import', 'intake:read', 'intake:review', 'vaccination:read', 'extraction:read', 'extraction:run', 'extraction:correct', 'message:read', 'message:reply', 'pharmacy:read', 'pharmacy:dispense', 'assistant:read', 'assistant:administer', 'audit:read', 'audit:export', 'inventory:read', 'inventory:adjust', 'inventory:administer',...PRESCRIBING,  'appointment:create', 'appointment:update', 'appointment:cancel', 'slot:administer', 'availability:manage', 'checkin:administer', 'queue:checkin', 'queue:pause','pricelist:read', 'invoice:read', 'invoice:create', 'payment:record', ...CLINICIAN, 'ward:read', 'bed:update', 'result:verify', 'admission:read', 'admission:create', 'admission:transfer', 'admission:discharge', 'labtest:read'],
  assistant: [ 'intake:read', 'intake:review', 'vaccination:read', 'extraction:read', 'extraction:run', 'extraction:correct', 'message:read', 'message:reply', 'refill:read', 'refill:approve', 'queue:checkin', 'availability:manage', 'vitals:read','pricelist:read', ...FRONT_DESK, ...NURSING, 'labtest:read', 'laborder:read', 'laborder:create', 'laborder:update', 'specimen:collect', 'pharmacy:read', 'pharmacy:dispense', 'inventory:read', 'inventory:adjust', 'inventory:administer', 'admission:create', 'admission:transfer', 'admission:discharge', 'report:read'],
  lab_tech: ['pricelist:read', 'invoice:read', 'invoice:create', 'payment:record', ...BENCH, 'result:verify', 'result:release', 'result:amend', 'labtest:administer', 'ward:read', 'admission:read'],
  /**
   * Deliberately empty. A patient's access is identity-scoped: every route they
   * use resolves their own record from the session (/me/..., requireRole
   * ('patient')) rather than taking an id from the URL.
   *
   * Facility-wide permissions must never appear here. This preset briefly held
   * invoice:read, meaning "read my invoices" — and the moment GET /invoices was
   * gated on invoice:read, that became the whole facility's invoice list for
   * every patient. The permission vocabulary has no notion of "mine", so a read
   * permission in a patient preset is always wider than intended.
   */
  patient: [],
};
