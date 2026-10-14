import type { NavItem, PortalRole } from '@connected-care/types';

export const doctorNav: NavItem[] = [
  { sec: 'Clinic' },
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', href: '/app/dashboard' },
  // Shown only to doctors who practise without an assistant — DoctorPortal
  // filters it out otherwise, so a staffed clinic never sees a desk it doesn't need.
  { id: 'solo', label: 'Solo Console', icon: 'register', href: '/app/solo' },
  { id: 'queue', label: 'Queue', icon: 'queue', href: '/app/queue' },
  { id: 'patients', label: 'Patients', icon: 'patients', href: '/app/patients' },
  { id: 'appointments', label: 'Appointments', icon: 'appts', href: '/app/appointments' },
  { id: 'messages', label: 'Messages', icon: 'help', href: '/app/messages' },
  { sec: 'Care' },
  { id: 'prescription', label: 'Prescription', icon: 'rx', href: '/app/prescribe/new' },
  { id: 'drug', label: 'Drug Search', icon: 'drug', href: '/app/drugs' },
  { id: 'followup', label: 'Follow-up Center', icon: 'followup', href: '/app/follow-ups' },
  { id: 'labs', label: 'Lab orders', icon: 'upload', href: '/app/labs' },
  { id: 'inventory', label: 'Inventory', icon: 'drug', href: '/app/inventory' },
  { id: 'analytics', label: 'Analytics', icon: 'analytics', href: '/app/analytics' },
  { id: 'assistants', label: 'My Assistants', icon: 'patients', href: '/app/assistants' },
  { id: 'chambers', label: 'My Chambers', icon: 'chambers', href: '/app/chambers' },
  { id: 'ai', label: 'AI Chat', icon: 'ai', href: '/app/ai' },
  { sec: 'Account' },
  { id: 'profile', label: 'Profile', icon: 'profile', href: '/app/profile' },
  { id: 'settings', label: 'Settings', icon: 'settings', href: '/app/settings' },
  { id: 'billing', label: 'Subscription', icon: 'rx', href: '/app/billing' },
  { id: 'help', label: 'Help & FAQ', icon: 'help', href: '/app/faq' },
];

export const assistantNav: NavItem[] = [
  { sec: 'Reception' },
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', href: '/desk' },
  { id: 'register', label: 'Register Patient', icon: 'register', href: '/desk/register' },
  { id: 'queue', label: 'Queue', icon: 'queue', href: '/desk/queue' },
  { id: 'appointments', label: 'Appointments', icon: 'appts', href: '/desk/appointments' },
  { id: 'messages', label: 'Messages', icon: 'help', href: '/desk/messages' },
  { sec: 'Records' },
  { id: 'upload', label: 'Upload Reports', icon: 'upload', href: '/desk/upload' },
  { id: 'labs', label: 'Lab orders', icon: 'upload', href: '/desk/labs' },
  { id: 'pharmacy', label: 'Pharmacy', icon: 'drug', href: '/desk/pharmacy' },
  { id: 'vaccines', label: 'Vaccines', icon: 'followup', href: '/desk/vaccines' },
  { id: 'patients', label: 'Patient Directory', icon: 'patients', href: '/desk/patients' },
  { id: 'billing', label: 'Billing', icon: 'billing', href: '/desk/billing' },
  { sec: 'Account' },
  { id: 'settings', label: 'Settings', icon: 'settings', href: '/desk/settings' },
  { id: 'help', label: 'Help & FAQ', icon: 'help', href: '/desk/help' },
];

export const patientNav: NavItem[] = [
  { sec: 'My health' },
  { id: 'home', label: 'Home', icon: 'dashboard', href: '/patient/desktop' },
  { id: 'medicines', label: 'Medicines', icon: 'rx', href: '/patient/desktop/medicines' },
  { id: 'history', label: 'History', icon: 'history', href: '/patient/desktop/history' },
  { id: 'appointments', label: 'Appointments', icon: 'appts', href: '/patient/desktop/appointments' },
  { id: 'profile', label: 'Profile', icon: 'profile', href: '/patient/desktop/profile' },
  { sec: 'More' },
  { id: 'blood', label: 'Need blood?', icon: 'help', href: '/blood/knock-us' },
  { id: 'help', label: 'Help & FAQ', icon: 'help', href: '/patient/desktop/help' },
];

/** Platform owner console — MessMate-style sidebar (used by /backend) */
export const backendNav: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', href: '/backend' },
  { sec: 'Users & access' },
  { id: 'users', label: 'User management', icon: 'staff', href: '/backend/users' },
  { id: 'organizations', label: 'Organizations', icon: 'chambers', href: '/backend/organizations' },
  { id: 'roles', label: 'Role management', icon: 'register', href: '/backend/assistants' },
  { sec: 'Revenue' },
  { id: 'premium', label: 'Premium accounts', icon: 'billing', href: '/backend/premium' },
  { id: 'subscriptions', label: 'Subscription plans', icon: 'billing', href: '/backend/subscriptions' },
  { id: 'payments', label: 'Payments', icon: 'billing', href: '/backend/payments' },
  { id: 'gateway', label: 'Payment gateway', icon: 'settings', href: '/backend/gateway' },
  { sec: 'Integrations' },
  { id: 'sms', label: 'SMS gateway', icon: 'help', href: '/backend/sms' },
  { id: 'email', label: 'Email gateway', icon: 'help', href: '/backend/email' },
  { id: 'storage', label: 'File storage', icon: 'upload', href: '/backend/storage' },
  { id: 'push', label: 'Push notifications', icon: 'help', href: '/backend/push' },
  { id: 'ai', label: 'AI assistant', icon: 'help', href: '/backend/ai' },
  { id: 'webhooks', label: 'Webhooks', icon: 'analytics', href: '/backend/webhooks' },
  { id: 'api-status', label: 'API status', icon: 'cms', href: '/backend/status' },
  { id: 'api-map', label: 'API map', icon: 'analytics', href: '/backend/api-map' },
  { sec: 'Clinical ops' },
  { id: 'patients', label: 'Patients', icon: 'patients', href: '/backend/patients' },
  { id: 'prescriptions', label: 'Prescriptions', icon: 'rx', href: '/backend/prescriptions' },
  { id: 'reports', label: 'Reports', icon: 'upload', href: '/backend/reports' },
  { id: 'queue', label: 'Live queue', icon: 'queue', href: '/backend/queue' },
  { id: 'doctors', label: 'Doctors', icon: 'doctors', href: '/backend/doctors' },
  { id: 'drugs', label: 'Medicine catalog', icon: 'drug', href: '/backend/drugs' },
  { id: 'chambers', label: 'Chambers', icon: 'chambers', href: '/backend/chambers' },
  { sec: 'Blood support' },
  { id: 'blood-donors', label: 'Blood donors', icon: 'patients', href: '/backend/blood/donors' },
  { id: 'blood-requests', label: 'Blood requests', icon: 'help', href: '/backend/blood/requests' },
  { id: 'blood-contacts', label: 'Contact submissions', icon: 'help', href: '/backend/blood/contacts' },
  { id: 'blood-emails', label: 'Email logs', icon: 'history', href: '/backend/blood/emails' },
  { sec: 'Safety' },
  { id: 'audit', label: 'Audit logs', icon: 'audit', href: '/backend/audit' },
  { id: 'login-logs', label: 'Login logs', icon: 'history', href: '/backend/login-logs' },
  { sec: 'Tools' },
  { id: 'help', label: 'Help & FAQ', icon: 'help', href: '/backend/help' },
  { id: 'notifications', label: 'Notifications', icon: 'help', href: '/backend/notifications' },
  { id: 'feature-flags', label: 'Feature flags', icon: 'billing', href: '/backend/feature-flags' },
  { id: 'backups', label: 'Backups', icon: 'upload', href: '/backend/backups' },
  { id: 'cms-settings', label: 'Platform settings', icon: 'settings', href: '/backend/cms/settings' },
  { sec: 'Account' },
  { id: 'account', label: 'My account', icon: 'profile', href: '/backend/account' },
];

export const orgNav: NavItem[] = [
  { sec: 'Organization' },
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', href: '/org' },
  { id: 'activity', label: 'Activity', icon: 'analytics', href: '/org/activity' },
  { id: 'announcements', label: 'Announcements', icon: 'help', href: '/org/announcements' },
  { id: 'doctors', label: 'Doctors', icon: 'doctors', href: '/org/doctors' },
  { id: 'billing', label: 'Billing', icon: 'rx', href: '/org/billing' },
  { sec: 'Hospital' },
  { id: 'hospital', label: 'Bed board', icon: 'queue', href: '/org/hospital' },
  { id: 'admissions', label: 'Admissions', icon: 'patients', href: '/org/admissions' },
  { id: 'wards', label: 'Wards & beds', icon: 'chambers', href: '/org/wards' },
];

/** Diagnostic bench. Short on purpose — a technologist works one screen. */
export const labNav: NavItem[] = [
  { sec: 'Bench' },
  { id: 'worklist', label: 'Worklist', icon: 'queue', href: '/lab' },
  { id: 'catalogue', label: 'Test catalogue', icon: 'drug', href: '/lab/tests' },
  { sec: 'Account' },
  { id: 'help', label: 'Help & FAQ', icon: 'help', href: '/lab/help' },
];

export const adminNav: NavItem[] = [
  { sec: 'Overview' },
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', href: '/admin' },
  { id: 'analytics', label: 'Analytics', icon: 'analytics', href: '/admin/analytics' },
  { sec: 'Manage' },
  { id: 'patients', label: 'Patients', icon: 'patients', href: '/admin/patients' },
  { id: 'appointments', label: 'Appointments', icon: 'appts', href: '/admin/appointments' },
  { id: 'queue', label: 'Queue', icon: 'queue', href: '/admin/queue' },
  { id: 'prescriptions', label: 'Prescriptions', icon: 'rx', href: '/admin/prescriptions' },
  { id: 'doctors', label: 'Doctors', icon: 'doctors', href: '/admin/doctors' },
  { id: 'staff', label: 'Staff & Roles', icon: 'staff', href: '/admin/staff' },
  { id: 'chambers', label: 'Chambers', icon: 'chambers', href: '/admin/chambers' },
  { id: 'drugs', label: 'Medicine catalog', icon: 'drug', href: '/admin/drugs' },
  { sec: 'Blood support' },
  { id: 'blood-donors', label: 'Blood donors', icon: 'patients', href: '/admin/blood/donors' },
  { id: 'blood-requests', label: 'Blood requests', icon: 'help', href: '/admin/blood/requests' },
  { id: 'blood-contacts', label: 'Contact submissions', icon: 'help', href: '/admin/blood/contacts' },
  { id: 'blood-emails', label: 'Email logs', icon: 'history', href: '/admin/blood/emails' },
  { sec: 'Revenue' },
  { id: 'billing', label: 'Subscriptions', icon: 'billing', href: '/admin/billing' },
  { sec: 'Safety' },
  { id: 'audit', label: 'Audit Logs', icon: 'audit', href: '/admin/audit' },
  { sec: 'System' },
  { id: 'help', label: 'Help & FAQ', icon: 'help', href: '/admin/help' },
  { id: 'settings', label: 'Settings', icon: 'settings', href: '/admin/settings' },
];

/** Primary tabs for Android bottom navigation (all portals). */
export const mobileBottomNav: Record<PortalRole, NavItem[]> = {
  patient: [
    { id: 'home', label: 'Home', icon: 'dashboard', href: '/patient/desktop' },
    { id: 'medicines', label: 'Meds', icon: 'rx', href: '/patient/desktop/medicines' },
    { id: 'history', label: 'History', icon: 'history', href: '/patient/desktop/history' },
    { id: 'appointments', label: 'Appts', icon: 'appts', href: '/patient/desktop/appointments' },
    { id: 'profile', label: 'Profile', icon: 'profile', href: '/patient/desktop/profile' },
  ],
  doctor: [
    { id: 'dashboard', label: 'Home', icon: 'dashboard', href: '/app/dashboard' },
    { id: 'queue', label: 'Queue', icon: 'queue', href: '/app/queue' },
    { id: 'patients', label: 'Patients', icon: 'patients', href: '/app/patients' },
    { id: 'messages', label: 'Messages', icon: 'help', href: '/app/messages' },
    { id: 'settings', label: 'Settings', icon: 'settings', href: '/app/settings' },
  ],
  assistant: [
    { id: 'dashboard', label: 'Home', icon: 'dashboard', href: '/desk' },
    { id: 'queue', label: 'Queue', icon: 'queue', href: '/desk/queue' },
    { id: 'register', label: 'Register', icon: 'register', href: '/desk/register' },
    { id: 'patients', label: 'Patients', icon: 'patients', href: '/desk/patients' },
    { id: 'settings', label: 'Settings', icon: 'settings', href: '/desk/settings' },
  ],
  admin: [
    { id: 'dashboard', label: 'Home', icon: 'dashboard', href: '/admin' },
    { id: 'patients', label: 'Patients', icon: 'patients', href: '/admin/patients' },
    { id: 'queue', label: 'Queue', icon: 'queue', href: '/admin/queue' },
    { id: 'staff', label: 'Staff', icon: 'staff', href: '/admin/staff' },
    { id: 'settings', label: 'Settings', icon: 'settings', href: '/admin/settings' },
  ],
  org: [
    { id: 'dashboard', label: 'Home', icon: 'dashboard', href: '/org' },
    { id: 'doctors', label: 'Doctors', icon: 'doctors', href: '/org/doctors' },
    { id: 'billing', label: 'Billing', icon: 'billing', href: '/org/billing' },
  ],
  lab: [
    { id: 'worklist', label: 'Worklist', icon: 'queue', href: '/lab' },
    { id: 'catalogue', label: 'Tests', icon: 'drug', href: '/lab/tests' },
  ],
  backend: [
    { id: 'dashboard', label: 'Home', icon: 'dashboard', href: '/backend' },
    { id: 'users', label: 'Users', icon: 'staff', href: '/backend/users' },
    { id: 'organizations', label: 'Orgs', icon: 'chambers', href: '/backend/organizations' },
    { id: 'status', label: 'Status', icon: 'analytics', href: '/backend/status' },
    { id: 'account', label: 'Account', icon: 'profile', href: '/backend/account' },
  ],
};

export const platformAdminNav: NavItem[] = [
  { sec: 'Overview' },
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', href: '/admin' },
  { sec: 'Users & access' },
  { id: 'users', label: 'User management', icon: 'staff', href: '/admin/users' },
  { id: 'organizations', label: 'Organizations', icon: 'chambers', href: '/admin/organizations' },
  { id: 'platform-messages', label: 'Messages', icon: 'help', href: '/admin/platform-messages' },
  { id: 'drugs', label: 'Medicine catalog', icon: 'drug', href: '/admin/drugs' },
  { sec: 'Revenue' },
  { id: 'subscriptions', label: 'Subscriptions', icon: 'billing', href: '/admin/billing' },
  { id: 'payments', label: 'Payments', icon: 'billing', href: '/admin/payments' },
  { id: 'gateway', label: 'Payment Gateway', icon: 'settings', href: '/admin/gateway' },
  { sec: 'Safety' },
  { id: 'audit', label: 'Audit logs', icon: 'audit', href: '/admin/audit' },
  { id: 'login-logs', label: 'Login logs', icon: 'history', href: '/admin/login-logs' },
  { sec: 'Tools' },
  { id: 'help', label: 'Help & FAQ', icon: 'help', href: '/admin/help' },
  { id: 'backend', label: 'Backend console', icon: 'cms', href: '/backend' },
  { id: 'settings', label: 'Platform settings', icon: 'settings', href: '/admin/settings' },
];

/** Help & FAQ route per signed-in portal (sidebar + header icon) */
export const portalHelpHref: Record<PortalRole, string> = {
  doctor: '/app/faq',
  assistant: '/desk/help',
  patient: '/patient/desktop/help',
  admin: '/admin/help',
  backend: '/backend/help',
  org: '/org',
  lab: '/lab/help',
};

export interface PortalConfig {
  role: PortalRole;
  portalLabel: string;
  logoGradient: string;
  userName: string;
  userRole: string;
  userInit: string;
  userGrad: string;
  breadcrumbPrefix: string;
}

export const portalConfigs: Record<PortalRole, PortalConfig> = {
  doctor: {
    role: 'doctor',
    portalLabel: 'Doctor Portal',
    logoGradient: 'linear-gradient(135deg, #8CB9F3, #A6CCC1)',
    userName: 'Dr. Rezaul Ahmed',
    userRole: 'Cardiology · BMDC ✓',
    userInit: 'RA',
    userGrad: 'linear-gradient(135deg, #8CB9F3, #252B60)',
    breadcrumbPrefix: 'Doctor Portal',
  },
  assistant: {
    role: 'assistant',
    portalLabel: 'Assistant Portal',
    logoGradient: 'linear-gradient(135deg, #A6CCC1, #3F7A68)',
    userName: 'Fatima Rahman',
    userRole: 'Reception · Dhanmondi',
    userInit: 'FR',
    userGrad: 'linear-gradient(135deg, #A6CCC1, #3F7A68)',
    breadcrumbPrefix: 'Assistant Portal',
  },
  admin: {
    role: 'admin',
    portalLabel: 'Admin Console',
    logoGradient: 'linear-gradient(135deg, #EDD768, #C9AE2E)',
    userName: 'Admin User',
    userRole: 'Popular Diagnostics',
    userInit: 'AD',
    userGrad: 'linear-gradient(135deg, #EDD768, #252B60)',
    breadcrumbPrefix: 'Admin Console',
  },
  patient: {
    role: 'patient',
    portalLabel: 'Patient Portal',
    logoGradient: 'linear-gradient(135deg, #E6C3CC, #8CB9F3)',
    userName: 'Md. Shahidul Islam',
    userRole: 'Patient · B+ · Hypertension',
    userInit: 'SI',
    userGrad: 'linear-gradient(135deg, #E6C3CC, #252B60)',
    breadcrumbPrefix: 'Patient Portal',
  },
  backend: {
    role: 'backend',
    portalLabel: 'Backend Console',
    logoGradient: 'linear-gradient(135deg, #252B60, #8CB9F3)',
    userName: 'API Administrator',
    userRole: 'Live database · Multi-tenant',
    userInit: 'API',
    userGrad: 'linear-gradient(135deg, #252B60, #4F5177)',
    breadcrumbPrefix: 'Backend Console',
  },
  lab: {
    role: 'lab',
    portalLabel: 'Diagnostic Lab',
    logoGradient: 'linear-gradient(135deg, #2AA39A, #10514C)',
    userName: 'Lab Technologist',
    userRole: 'Diagnostic bench',
    userInit: 'LT',
    userGrad: 'linear-gradient(135deg, #2AA39A, #10514C)',
    breadcrumbPrefix: 'Diagnostic Lab',
  },
  org: {
    role: 'org',
    portalLabel: 'Organization Portal',
    logoGradient: 'linear-gradient(135deg, #7C5CFC, #4F46E5)',
    userName: 'Organization Owner',
    userRole: 'Clinic administration',
    userInit: 'OR',
    userGrad: 'linear-gradient(135deg, #7C5CFC, #252B60)',
    breadcrumbPrefix: 'Organization Portal',
  },
};
