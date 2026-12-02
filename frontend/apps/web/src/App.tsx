import { Routes, Route, Navigate } from 'react-router-dom';
import { Suspense, lazy } from 'react';
import { DarkModeToggle } from './components/DarkModeToggle';
import { PortalAuthLayout } from './layouts/PortalAuthLayout';
import { AssistantDeskLayout } from './layouts/AssistantDeskLayout';
import { PlatformOnly } from './components/PlatformOnly';
import { PatientDesktopLayout } from './layouts/PatientDesktopLayout';

/*
 * Every page is loaded on demand.
 *
 * Eagerly importing all 156 routes produced a single 1.25 MB bundle, which
 * meant a patient on a 2G connection downloaded the whole backend admin
 * console before they could see a login box. Splitting per route means each
 * person pays for the portal they actually opened.
 */
const BackendDashboard = lazy(() => import('./pages/backend/DashboardPage'));
const BackendStatus = lazy(() => import('./pages/backend/StatusPage'));
const BackendPatients = lazy(() => import('./pages/backend/PatientsPage'));
const BackendPatientDetail = lazy(() => import('./pages/backend/PatientDetailPage'));
const BackendQueue = lazy(() => import('./pages/backend/QueuePage'));
const BackendAppointments = lazy(() => import('./pages/backend/AppointmentsPage'));
const BackendDrugs = lazy(() => import('./pages/backend/DrugsPage'));
const BackendStaff = lazy(() => import('./pages/backend/StaffPage'));
const BackendAssistants = lazy(() => import('./pages/backend/AssistantsPage'));
const BackendChambers = lazy(() => import('./pages/backend/ChambersPage'));
const BackendNotifications = lazy(() => import('./pages/backend/NotificationsPage'));
const BackendAudit = lazy(() => import('./pages/backend/AuditPage'));
const BackendOrganization = lazy(() => import('./pages/backend/OrganizationPage'));
const BackendDoctors = lazy(() => import('./pages/backend/DoctorsPage'));
const BackendPrescriptions = lazy(() => import('./pages/backend/PrescriptionsPage'));
const BackendReports = lazy(() => import('./pages/backend/ReportsPage'));
const BackendFeatureFlags = lazy(() => import('./pages/backend/FeatureFlagsPage'));
const BackendBackups = lazy(() => import('./pages/backend/BackupsPage'));
const BackendFaq = lazy(() => import('./pages/backend/FaqPage'));
const BackendApiMap = lazy(() => import('./pages/backend/ApiMapPage'));
const BackendGateway = lazy(() => import('./pages/backend/GatewayPage'));
const BackendSms = lazy(() => import('./pages/backend/SmsGatewayPage'));
const BackendEmail = lazy(() => import('./pages/backend/EmailGatewayPage'));
const BackendStorage = lazy(() => import('./pages/backend/StoragePage'));
const BackendPush = lazy(() => import('./pages/backend/PushGatewayPage'));
const BackendAi = lazy(() => import('./pages/backend/AiSettingsPage'));
const BackendWebhooks = lazy(() => import('./pages/backend/WebhooksPage'));
const PlatformMessages = lazy(() => import('./pages/admin/PlatformMessagesPage'));
const BackendPayments = lazy(() => import('./pages/backend/PaymentsPage'));
const BackendUsers = lazy(() => import('./pages/backend/UsersPage'));
const BackendOrganizations = lazy(() => import('./pages/backend/OrganizationsPage'));
const BackendOrganizationDetail = lazy(() => import('./pages/backend/OrganizationDetailPage'));
const BackendLoginLogs = lazy(() => import('./pages/backend/LoginLogsPage'));
const BackendAccount = lazy(() => import('./pages/backend/AccountPage'));
const BackendSubscriptions = lazy(() => import('./pages/backend/SubscriptionsPage'));
const BackendPremium = lazy(() => import('./pages/backend/PremiumAccountsPage'));
const LandingPage = lazy(() => import('./pages/public/LandingPage'));
const WebsitePage = lazy(() => import('./pages/public/WebsitePage'));
const LoginPage = lazy(() => import('./pages/public/LoginPage'));
const ForgotPasswordPage = lazy(() => import('./pages/public/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/public/ResetPasswordPage'));
const RegisterPage = lazy(() => import('./pages/public/RegisterPage'));
const PublicPrescriptionPage = lazy(() => import('./pages/public/PublicPrescriptionPage'));
const OnboardingPage = lazy(() => import('./pages/public/OnboardingPage'));
const PortalsPage = lazy(() => import('./pages/public/PortalsPage'));
const DemoPage = lazy(() => import('./pages/public/DemoPage'));
const DemoBillingPage = lazy(() => import('./pages/public/DemoBillingPage'));
const DoctorDashboard = lazy(() => import('./pages/doctor/DashboardPage'));
const DoctorQueue = lazy(() => import('./pages/doctor/QueuePage'));
const SoloConsole = lazy(() => import('./pages/doctor/SoloConsolePage'));
const SelfCheckIn = lazy(() => import('./pages/public/SelfCheckInPage'));
const LabWorklist = lazy(() => import('./pages/lab/WorklistPage'));
const LabOrder = lazy(() => import('./pages/lab/OrderPage'));
const LabQc = lazy(() => import('./pages/lab/QcPage'));
const LabTests = lazy(() => import('./pages/lab/TestsPage'));
const DoctorPatients = lazy(() => import('./pages/doctor/PatientsPage'));
const PatientHistoryPage = lazy(() => import('./pages/doctor/PatientHistoryPage'));
const PrescriptionPage = lazy(() => import('./pages/doctor/PrescriptionPage'));
const DoctorAppointments = lazy(() => import('./pages/doctor/AppointmentsPage'));
const TeleconsultPage = lazy(() => import('./pages/doctor/TeleconsultPage'));
const DrugSearchPage = lazy(() => import('./pages/doctor/DrugSearchPage'));
const FollowUpsPage = lazy(() => import('./pages/doctor/FollowUpsPage'));
const DoctorMessages = lazy(() => import('./pages/doctor/MessagesPage'));
const AnalyticsPage = lazy(() => import('./pages/doctor/AnalyticsPage'));
const AiChatPage = lazy(() => import('./pages/doctor/AiChatPage'));
const LabOrdersPage = lazy(() => import('./pages/doctor/LabOrdersPage'));
const InventoryPage = lazy(() => import('./pages/doctor/InventoryPage'));
const AssistantLabOrders = lazy(() => import('./pages/assistant/LabOrdersPage'));
const AssistantPharmacy = lazy(() => import('./pages/assistant/PharmacyOrdersPage'));
const AssistantVaccines = lazy(() => import('./pages/assistant/VaccinationsPage'));
const ProfilePage = lazy(() => import('./pages/doctor/ProfilePage'));
const ChambersPage = lazy(() => import('./pages/doctor/ChambersPage'));
const SettingsPage = lazy(() => import('./pages/doctor/SettingsPage'));
const BillingPage = lazy(() => import('./pages/doctor/BillingPage'));
const AssistantsPage = lazy(() => import('./pages/doctor/AssistantsPage'));
const FaqPage = lazy(() => import('./pages/doctor/FaqPage'));
const AssistantDashboard = lazy(() => import('./pages/assistant/DashboardPage'));
const AssistantRegister = lazy(() => import('./pages/assistant/RegisterPage'));
const AssistantQueue = lazy(() => import('./pages/assistant/QueuePage'));
const AssistantAppointments = lazy(() => import('./pages/assistant/AppointmentsPage'));
const AssistantUpload = lazy(() => import('./pages/assistant/UploadPage'));
const AssistantPatients = lazy(() => import('./pages/assistant/PatientsPage'));
const AssistantPatientDetail = lazy(() => import('./pages/assistant/AssistantPatientDetailPage'));
const AssistantBilling = lazy(() => import('./pages/assistant/BillingPage'));
const AssistantSettings = lazy(() => import('./pages/assistant/SettingsPage'));
const AssistantFaq = lazy(() => import('./pages/assistant/FaqPage'));
const AssistantMessages = lazy(() => import('./pages/assistant/MessagesPage'));
const OrgDashboard = lazy(() => import('./pages/org/DashboardPage'));
const OrgDoctors = lazy(() => import('./pages/org/DoctorsPage'));
const OrgBilling = lazy(() => import('./pages/org/BillingPage'));
const OrgActivity = lazy(() => import('./pages/org/ActivityPage'));
const OrgAnnouncements = lazy(() => import('./pages/org/AnnouncementsPage'));
const OrgBedBoard = lazy(() => import('./pages/org/BedBoardPage'));
const OrgAdmissions = lazy(() => import('./pages/org/AdmissionsPage'));
const OrgWards = lazy(() => import('./pages/org/WardsPage'));
const OrgReception = lazy(() => import('./pages/org/OrgReceptionPage'));
const OrgCashier = lazy(() => import('./pages/org/OrgCashierPage'));
const AdminDashboard = lazy(() => import('./pages/admin/DashboardPage'));
const AdminAnalytics = lazy(() => import('./pages/admin/AnalyticsPage'));
const AdminBilling = lazy(() => import('./pages/admin/BillingPage'));
const AdminDoctors = lazy(() => import('./pages/admin/DoctorsPage'));
const AdminStaff = lazy(() => import('./pages/admin/StaffPage'));
const AdminRoles = lazy(() => import('./pages/admin/RolesPage'));
const AdminBranches = lazy(() => import('./pages/admin/BranchesPage'));
const AdminInterop = lazy(() => import('./pages/admin/InteropPage'));
const EquipmentPage = lazy(() => import('./pages/shared/EquipmentPage'));
const IncidentsPage = lazy(() => import('./pages/shared/IncidentsPage'));
const ImagingPage = lazy(() => import('./pages/shared/ImagingPage'));
const LedgerPage = lazy(() => import('./pages/admin/LedgerPage'));
const HrPage = lazy(() => import('./pages/shared/HrPage'));
const MyHrPage = lazy(() => import('./pages/shared/MyHrPage'));
const BloodBankPage = lazy(() => import('./pages/shared/BloodBankPage'));
const TheatrePage = lazy(() => import('./pages/shared/TheatrePage'));
const CriticalCarePage = lazy(() => import('./pages/shared/CriticalCarePage'));
const ProcurementPage = lazy(() => import('./pages/shared/ProcurementPage'));
const AdminChambers = lazy(() => import('./pages/admin/ChambersPage'));
const AdminAudit = lazy(() => import('./pages/admin/AuditPage'));
const AdminSettings = lazy(() => import('./pages/admin/SettingsPage'));
const AdminFaq = lazy(() => import('./pages/admin/FaqPage'));
const AdminDrugs = lazy(() => import('./pages/admin/DrugsPage'));
const AdminAppointments = lazy(() => import('./pages/admin/AdminAppointmentsPage'));
const AdminQueue = lazy(() => import('./pages/admin/AdminQueuePage'));
const AdminPrescriptions = lazy(() => import('./pages/admin/AdminPrescriptionsPage'));
const AdminPatients = lazy(() => import('./pages/admin/PatientsPage'));
const AdminPatientDetail = lazy(() => import('./pages/admin/PatientDetailPage'));
const PlatformUsersPage = lazy(() => import('./pages/admin/PlatformUsersPage'));
const PlatformOrganizationsPage = lazy(() => import('./pages/admin/PlatformOrganizationsPage'));
const PaymentsPage = lazy(() => import('./pages/admin/PaymentsPage'));
const GatewayPage = lazy(() => import('./pages/admin/GatewayPage'));
const LoginLogsPage = lazy(() => import('./pages/admin/LoginLogsPage'));
const CmsContentPage = lazy(() => import('./pages/admin/CmsContentPage'));
const CmsThemePage = lazy(() => import('./pages/admin/CmsThemePage'));
const CmsSettingsPage = lazy(() => import('./pages/admin/CmsSettingsPage'));
const PatientDesktopRoute = lazy(() => import('./pages/patient/PatientPortalPage').then((m) => ({ default: m.PatientDesktopRoute })));
const PatientPortalRedirect = lazy(() => import('./pages/patient/PatientPortalPage').then((m) => ({ default: m.PatientPortalRedirect })));
const PatientHelpRoute = lazy(() => import('./pages/patient/PatientHelpPage').then((m) => ({ default: m.PatientHelpRoute })));
const MyAdmissionRoute = lazy(() => import('./pages/patient/MyAdmissionPage').then((m) => ({ default: m.MyAdmissionRoute })));
const MyImagingRoute = lazy(() => import('./pages/patient/MyImagingPage').then((m) => ({ default: m.MyImagingRoute })));
const PortalFaqRedirect = lazy(() => import('./pages/shared/PortalFaqRedirect').then((m) => ({ default: m.PortalFaqRedirect })));
const BloodLayout = lazy(() => import('./pages/blood/BloodLayout').then((m) => ({ default: m.BloodLayout })));
const BloodHomePage = lazy(() => import('./pages/blood/BloodHomePage'));
const BloodSearchPage = lazy(() => import('./pages/blood/BloodSearchPage'));
const BloodKnockUsPage = lazy(() => import('./pages/blood/BloodKnockUsPage'));
const BloodContactPage = lazy(() => import('./pages/blood/BloodContactPage'));
const BloodGuidelinesPage = lazy(() => import('./pages/blood/BloodGuidelinesPage'));
const BloodDonorRegisterPage = lazy(() => import('./pages/blood/BloodDonorRegisterPage'));
const BloodDonorsPage = lazy(() => import('./pages/admin/blood/BloodDonorsPage'));
const BloodRequestsPage = lazy(() => import('./pages/admin/blood/BloodRequestsPage'));
const BloodContactsPage = lazy(() => import('./pages/admin/blood/BloodContactsPage'));
const BloodEmailLogsPage = lazy(() => import('./pages/admin/blood/BloodEmailLogsPage'));

/** Shown while a route's chunk downloads. Deliberately plain. */
function RouteFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      style={{ display: 'grid', placeItems: 'center', minHeight: '60vh', gap: 12 }}
    >
      <div className="cc-spinner" aria-hidden />
      <span className="cc-sr-only">Loading</span>
    </div>
  );
}

export default function App() {
  return (
    <>
    <DarkModeToggle />
    <Suspense fallback={<RouteFallback />}>
    <Routes>
      <Route path="/" element={<WebsitePage />} />
      <Route path="/portals" element={<LandingPage />} />
      <Route path="/site" element={<Navigate to="/" replace />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/rx/:token" element={<PublicPrescriptionPage />} />
      <Route path="/checkin/:token" element={<SelfCheckIn />} />
      <Route path="/onboarding" element={<OnboardingPage />} />
      <Route path="/portals" element={<PortalsPage />} />
      <Route path="/demo" element={<DemoPage />} />
      <Route path="/billing/:gateway" element={<DemoBillingPage />} />

      <Route path="/blood" element={<BloodLayout />}>
        <Route index element={<BloodHomePage />} />
        <Route path="search" element={<BloodSearchPage />} />
        <Route path="knock-us" element={<BloodKnockUsPage />} />
        <Route path="contact" element={<BloodContactPage />} />
        <Route path="guidelines" element={<BloodGuidelinesPage />} />
        <Route path="register" element={<BloodDonorRegisterPage />} />
      </Route>

      <Route path="/patient" element={<PatientPortalRedirect />} />
      <Route path="/patient/desktop" element={<PatientDesktopLayout />}>
        <Route index element={<PatientDesktopRoute />} />
        <Route path="help" element={<PatientHelpRoute />} />
        <Route path="my-bed" element={<MyAdmissionRoute />} />
        <Route path="imaging" element={<MyImagingRoute />} />
        <Route path=":screen" element={<PatientDesktopRoute />} />
      </Route>
      <Route path="/faq" element={<PortalFaqRedirect />} />

      <Route element={<PortalAuthLayout role="doctor" />}>
        <Route path="/app/dashboard" element={<DoctorDashboard />} />
        <Route path="/app/queue" element={<DoctorQueue />} />
        <Route path="/app/solo" element={<SoloConsole />} />
        <Route path="/app/patients" element={<DoctorPatients />} />
        <Route path="/app/patients/:id" element={<PatientHistoryPage />} />
        <Route path="/app/prescribe/:patientId" element={<PrescriptionPage />} />
        <Route path="/app/appointments" element={<DoctorAppointments />} />
        <Route path="/app/messages" element={<DoctorMessages />} />
        <Route path="/app/teleconsult/:apptId" element={<TeleconsultPage />} />
        <Route path="/app/drugs" element={<DrugSearchPage />} />
        <Route path="/app/follow-ups" element={<FollowUpsPage />} />
        <Route path="/app/labs" element={<LabOrdersPage />} />
        <Route path="/app/imaging" element={<ImagingPage portal="doctor" />} />
        <Route path="/app/my-hr" element={<MyHrPage portal="doctor" />} />
        <Route path="/app/blood-bank" element={<BloodBankPage portal="doctor" />} />
        <Route path="/app/theatre" element={<TheatrePage portal="doctor" />} />
        <Route path="/app/critical-care" element={<CriticalCarePage portal="doctor" />} />
        <Route path="/app/inventory" element={<InventoryPage />} />
        <Route path="/app/analytics" element={<AnalyticsPage />} />
        <Route path="/app/ai" element={<AiChatPage />} />
        <Route path="/app/profile" element={<ProfilePage />} />
        <Route path="/app/settings" element={<SettingsPage />} />
        <Route path="/app/billing" element={<BillingPage />} />
        <Route path="/app/assistants" element={<AssistantsPage />} />
        <Route path="/app/chambers" element={<ChambersPage />} />
        <Route path="/app/faq" element={<FaqPage />} />
        <Route path="/app" element={<Navigate to="/app/dashboard" replace />} />
        <Route path="/app/*" element={<Navigate to="/app/dashboard" replace />} />
      </Route>

      <Route element={<PortalAuthLayout role="assistant" />}>
        <Route element={<AssistantDeskLayout />}>
          <Route path="/desk" element={<AssistantDashboard />} />
          <Route path="/desk/register" element={<AssistantRegister />} />
          <Route path="/desk/queue" element={<AssistantQueue />} />
          <Route path="/desk/appointments" element={<AssistantAppointments />} />
          <Route path="/desk/messages" element={<AssistantMessages />} />
          <Route path="/desk/upload" element={<AssistantUpload />} />
          <Route path="/desk/labs" element={<AssistantLabOrders />} />
          <Route path="/desk/imaging" element={<ImagingPage portal="desk" />} />
          <Route path="/desk/hr" element={<HrPage portal="desk" />} />
          <Route path="/desk/blood-bank" element={<BloodBankPage portal="desk" />} />
          <Route path="/desk/theatre" element={<TheatrePage portal="desk" />} />
          <Route path="/desk/procurement" element={<ProcurementPage portal="desk" />} />
          <Route path="/desk/critical-care" element={<CriticalCarePage portal="desk" />} />
          <Route path="/desk/my-hr" element={<MyHrPage portal="desk" />} />
          <Route path="/desk/pharmacy" element={<AssistantPharmacy />} />
          <Route path="/desk/equipment" element={<EquipmentPage portal="desk" />} />
          <Route path="/desk/incidents" element={<IncidentsPage portal="desk" />} />
          <Route path="/desk/vaccines" element={<AssistantVaccines />} />
          <Route path="/desk/patients" element={<AssistantPatients />} />
          <Route path="/desk/patients/:id" element={<AssistantPatientDetail />} />
          <Route path="/desk/billing" element={<AssistantBilling />} />
          <Route path="/desk/settings" element={<AssistantSettings />} />
          <Route path="/desk/help" element={<AssistantFaq />} />
          <Route path="/desk/*" element={<Navigate to="/desk" replace />} />
        </Route>
      </Route>

      <Route element={<PortalAuthLayout role="admin" />}>
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="/admin/analytics" element={<AdminAnalytics />} />
        <Route path="/admin/patients" element={<AdminPatients />} />
        <Route path="/admin/patients/:id" element={<AdminPatientDetail />} />
        <Route path="/admin/appointments" element={<AdminAppointments />} />
        <Route path="/admin/queue" element={<AdminQueue />} />
        <Route path="/admin/prescriptions" element={<AdminPrescriptions />} />
        <Route path="/admin/billing" element={<AdminBilling />} />
        <Route path="/admin/doctors" element={<AdminDoctors />} />
        <Route path="/admin/staff" element={<AdminStaff />} />
        <Route path="/admin/roles" element={<AdminRoles />} />
        <Route path="/admin/branches" element={<AdminBranches />} />
        <Route path="/admin/interop" element={<AdminInterop />} />
        <Route path="/admin/equipment" element={<EquipmentPage portal="admin" />} />
        <Route path="/admin/incidents" element={<IncidentsPage portal="admin" />} />
        <Route path="/admin/ledger" element={<LedgerPage />} />
        <Route path="/admin/hr" element={<HrPage portal="admin" />} />
        <Route path="/admin/blood-bank" element={<BloodBankPage portal="admin" />} />
        <Route path="/admin/theatre" element={<TheatrePage portal="admin" />} />
        <Route path="/admin/procurement" element={<ProcurementPage portal="admin" />} />
        <Route path="/admin/critical-care" element={<CriticalCarePage portal="admin" />} />
        <Route path="/admin/my-hr" element={<MyHrPage portal="admin" />} />
        <Route path="/admin/chambers" element={<AdminChambers />} />
        <Route path="/admin/drugs" element={<AdminDrugs />} />
        <Route path="/admin/users" element={<PlatformOnly><PlatformUsersPage /></PlatformOnly>} />
        <Route path="/admin/organizations" element={<PlatformOnly><PlatformOrganizationsPage /></PlatformOnly>} />
        <Route path="/admin/platform-messages" element={<PlatformOnly><PlatformMessages /></PlatformOnly>} />
        <Route path="/admin/payments" element={<PaymentsPage />} />
        <Route path="/admin/gateway" element={<GatewayPage />} />
        <Route path="/admin/login-logs" element={<LoginLogsPage />} />
        <Route path="/admin/audit" element={<AdminAudit />} />
        <Route path="/admin/settings" element={<AdminSettings />} />
        <Route path="/admin/help" element={<AdminFaq />} />
        <Route path="/admin/blood/donors" element={<BloodDonorsPage />} />
        <Route path="/admin/blood/requests" element={<BloodRequestsPage />} />
        <Route path="/admin/blood/contacts" element={<BloodContactsPage />} />
        <Route path="/admin/blood/emails" element={<BloodEmailLogsPage />} />
        <Route path="/admin/*" element={<Navigate to="/admin" replace />} />
      </Route>
      <Route path="/admin/backend" element={<Navigate to="/backend" replace />} />
      <Route path="/admin/cms/*" element={<Navigate to="/backend/cms/content" replace />} />

      <Route element={<PortalAuthLayout role="lab" loginRole="lab_tech" />}>
        <Route path="/lab" element={<LabWorklist />} />
        <Route path="/lab/orders/:id" element={<LabOrder />} />
        <Route path="/lab/tests" element={<LabTests />} />
        <Route path="/lab/qc" element={<LabQc />} />
        <Route path="/lab/blood-bank" element={<BloodBankPage portal="lab" />} />
        <Route path="/lab/*" element={<Navigate to="/lab" replace />} />
      </Route>

      <Route element={<PortalAuthLayout role="org" />}>
        <Route path="/org" element={<OrgDashboard />} />
        <Route path="/org/activity" element={<OrgActivity />} />
        <Route path="/org/announcements" element={<OrgAnnouncements />} />
        <Route path="/org/doctors" element={<OrgDoctors />} />
        <Route path="/org/staff" element={<AdminStaff portal="org" />} />
        <Route path="/org/roles" element={<AdminRoles portal="org" />} />
        <Route path="/org/branches" element={<AdminBranches portal="org" />} />
        <Route path="/org/chambers" element={<AdminChambers portal="org" />} />
        <Route path="/org/settings" element={<AdminSettings portal="org" />} />
        <Route path="/org/interop" element={<AdminInterop portal="org" />} />
        <Route path="/org/audit" element={<AdminAudit portal="org" />} />
        <Route path="/org/billing" element={<OrgBilling />} />
        <Route path="/org/hospital" element={<OrgBedBoard />} />
        <Route path="/org/admissions" element={<OrgAdmissions />} />
        <Route path="/org/wards" element={<OrgWards />} />
        <Route path="/org/critical-care" element={<CriticalCarePage portal="org" />} />
        <Route path="/org/theatre" element={<TheatrePage portal="org" />} />
        <Route path="/org/register" element={<OrgReception />} />
        <Route path="/org/cashier" element={<OrgCashier />} />
        <Route path="/org/pharmacy" element={<AssistantPharmacy portal="org" />} />
        <Route path="/org/inventory" element={<InventoryPage portal="org" />} />
        <Route path="/org/lab" element={<LabWorklist portal="org" />} />
        <Route path="/org/lab/orders/:id" element={<LabOrder portal="org" />} />
        <Route path="/org/lab/tests" element={<LabTests portal="org" />} />
        <Route path="/org/lab/qc" element={<LabQc portal="org" />} />
        <Route path="/org/imaging" element={<ImagingPage portal="org" />} />
        <Route path="/org/blood-bank" element={<BloodBankPage portal="org" />} />
        <Route path="/org/ledger" element={<LedgerPage portal="org" />} />
        <Route path="/org/hr" element={<HrPage portal="org" />} />
        <Route path="/org/equipment" element={<EquipmentPage portal="org" />} />
        <Route path="/org/procurement" element={<ProcurementPage portal="org" />} />
        <Route path="/org/incidents" element={<IncidentsPage portal="org" />} />
        <Route path="/org/*" element={<Navigate to="/org" replace />} />
      </Route>

      <Route path="/backend" element={<PortalAuthLayout role="backend" loginRole="backend_admin" />}>
        <Route index element={<BackendDashboard />} />
        <Route path="users" element={<BackendUsers />} />
        <Route path="organizations" element={<BackendOrganizations />} />
        <Route path="organizations/:id" element={<BackendOrganizationDetail />} />
        <Route path="subscriptions" element={<BackendSubscriptions />} />
        <Route path="premium" element={<BackendPremium />} />
        <Route path="payments" element={<BackendPayments />} />
        <Route path="payments/verify" element={<Navigate to="/backend/payments" replace />} />
        <Route path="gateway" element={<BackendGateway />} />
        <Route path="sms" element={<BackendSms />} />
        <Route path="email" element={<BackendEmail />} />
        <Route path="storage" element={<BackendStorage />} />
        <Route path="push" element={<BackendPush />} />
        <Route path="ai" element={<BackendAi />} />
        <Route path="webhooks" element={<BackendWebhooks />} />
        <Route path="login-logs" element={<BackendLoginLogs />} />
        <Route path="status" element={<BackendStatus />} />
        <Route path="api-map" element={<BackendApiMap />} />
        <Route path="patients" element={<BackendPatients />} />
        <Route path="patients/:id" element={<BackendPatientDetail />} />
        <Route path="prescriptions" element={<BackendPrescriptions />} />
        <Route path="reports" element={<BackendReports />} />
        <Route path="queue" element={<BackendQueue />} />
        <Route path="appointments" element={<BackendAppointments />} />
        <Route path="drugs" element={<BackendDrugs />} />
        <Route path="organization" element={<BackendOrganization />} />
        <Route path="doctors" element={<BackendDoctors />} />
        <Route path="staff" element={<BackendStaff />} />
        <Route path="assistants" element={<BackendAssistants />} />
        <Route path="chambers" element={<BackendChambers />} />
        <Route path="notifications" element={<BackendNotifications />} />
        <Route path="audit" element={<BackendAudit />} />
        <Route path="feature-flags" element={<BackendFeatureFlags />} />
        <Route path="backups" element={<BackendBackups />} />
        <Route path="cms/content" element={<CmsContentPage />} />
        <Route path="cms/theme" element={<CmsThemePage />} />
        <Route path="cms/settings" element={<CmsSettingsPage />} />
        <Route path="blood/donors" element={<BloodDonorsPage />} />
        <Route path="blood/requests" element={<BloodRequestsPage />} />
        <Route path="blood/contacts" element={<BloodContactsPage />} />
        <Route path="blood/emails" element={<BloodEmailLogsPage />} />
        <Route path="help" element={<BackendFaq />} />
        <Route path="account" element={<BackendAccount />} />
        <Route path="*" element={<Navigate to="/backend" replace />} />
      </Route>
    </Routes>
    </Suspense>
    </>
  );
}
