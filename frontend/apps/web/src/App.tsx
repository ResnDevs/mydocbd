import { Routes, Route, Navigate } from 'react-router-dom';
import { DarkModeToggle } from './components/DarkModeToggle';
import { PortalAuthLayout } from './layouts/PortalAuthLayout';
import { AssistantDeskLayout } from './layouts/AssistantDeskLayout';
import BackendDashboard from './pages/backend/DashboardPage';
import BackendStatus from './pages/backend/StatusPage';
import BackendPatients from './pages/backend/PatientsPage';
import BackendPatientDetail from './pages/backend/PatientDetailPage';
import BackendQueue from './pages/backend/QueuePage';
import BackendAppointments from './pages/backend/AppointmentsPage';
import BackendDrugs from './pages/backend/DrugsPage';
import BackendStaff from './pages/backend/StaffPage';
import BackendAssistants from './pages/backend/AssistantsPage';
import BackendChambers from './pages/backend/ChambersPage';
import BackendNotifications from './pages/backend/NotificationsPage';
import BackendAudit from './pages/backend/AuditPage';
import BackendOrganization from './pages/backend/OrganizationPage';
import BackendDoctors from './pages/backend/DoctorsPage';
import BackendPrescriptions from './pages/backend/PrescriptionsPage';
import BackendReports from './pages/backend/ReportsPage';
import BackendFeatureFlags from './pages/backend/FeatureFlagsPage';
import BackendBackups from './pages/backend/BackupsPage';
import BackendFaq from './pages/backend/FaqPage';
import BackendApiMap from './pages/backend/ApiMapPage';
import BackendGateway from './pages/backend/GatewayPage';
import BackendSms from './pages/backend/SmsGatewayPage';
import BackendEmail from './pages/backend/EmailGatewayPage';
import BackendStorage from './pages/backend/StoragePage';
import BackendPush from './pages/backend/PushGatewayPage';
import BackendAi from './pages/backend/AiSettingsPage';
import BackendWebhooks from './pages/backend/WebhooksPage';
import PlatformMessages from './pages/admin/PlatformMessagesPage';
import BackendPayments from './pages/backend/PaymentsPage';
import BackendUsers from './pages/backend/UsersPage';
import BackendOrganizations from './pages/backend/OrganizationsPage';
import BackendOrganizationDetail from './pages/backend/OrganizationDetailPage';
import BackendLoginLogs from './pages/backend/LoginLogsPage';
import BackendAccount from './pages/backend/AccountPage';
import BackendSubscriptions from './pages/backend/SubscriptionsPage';
import BackendPremium from './pages/backend/PremiumAccountsPage';
import LandingPage from './pages/public/LandingPage';
import WebsitePage from './pages/public/WebsitePage';
import LoginPage from './pages/public/LoginPage';
import ForgotPasswordPage from './pages/public/ForgotPasswordPage';
import ResetPasswordPage from './pages/public/ResetPasswordPage';
import RegisterPage from './pages/public/RegisterPage';
import PublicPrescriptionPage from './pages/public/PublicPrescriptionPage';
import OnboardingPage from './pages/public/OnboardingPage';
import PortalsPage from './pages/public/PortalsPage';
import DemoPage from './pages/public/DemoPage';
import DemoBillingPage from './pages/public/DemoBillingPage';
import DoctorDashboard from './pages/doctor/DashboardPage';
import DoctorQueue from './pages/doctor/QueuePage';
import SoloConsole from './pages/doctor/SoloConsolePage';
import SelfCheckIn from './pages/public/SelfCheckInPage';
import LabWorklist from './pages/lab/WorklistPage';
import LabOrder from './pages/lab/OrderPage';
import DoctorPatients from './pages/doctor/PatientsPage';
import PatientHistoryPage from './pages/doctor/PatientHistoryPage';
import PrescriptionPage from './pages/doctor/PrescriptionPage';
import DoctorAppointments from './pages/doctor/AppointmentsPage';
import TeleconsultPage from './pages/doctor/TeleconsultPage';
import DrugSearchPage from './pages/doctor/DrugSearchPage';
import FollowUpsPage from './pages/doctor/FollowUpsPage';
import DoctorMessages from './pages/doctor/MessagesPage';
import AnalyticsPage from './pages/doctor/AnalyticsPage';
import AiChatPage from './pages/doctor/AiChatPage';
import LabOrdersPage from './pages/doctor/LabOrdersPage';
import InventoryPage from './pages/doctor/InventoryPage';
import AssistantLabOrders from './pages/assistant/LabOrdersPage';
import AssistantPharmacy from './pages/assistant/PharmacyOrdersPage';
import AssistantVaccines from './pages/assistant/VaccinationsPage';
import ProfilePage from './pages/doctor/ProfilePage';
import ChambersPage from './pages/doctor/ChambersPage';
import SettingsPage from './pages/doctor/SettingsPage';
import BillingPage from './pages/doctor/BillingPage';
import AssistantsPage from './pages/doctor/AssistantsPage';
import FaqPage from './pages/doctor/FaqPage';
import AssistantDashboard from './pages/assistant/DashboardPage';
import AssistantRegister from './pages/assistant/RegisterPage';
import AssistantQueue from './pages/assistant/QueuePage';
import AssistantAppointments from './pages/assistant/AppointmentsPage';
import AssistantUpload from './pages/assistant/UploadPage';
import AssistantPatients from './pages/assistant/PatientsPage';
import AssistantPatientDetail from './pages/assistant/AssistantPatientDetailPage';
import AssistantBilling from './pages/assistant/BillingPage';
import AssistantSettings from './pages/assistant/SettingsPage';
import AssistantFaq from './pages/assistant/FaqPage';
import AssistantMessages from './pages/assistant/MessagesPage';
import OrgDashboard from './pages/org/DashboardPage';
import OrgDoctors from './pages/org/DoctorsPage';
import OrgBilling from './pages/org/BillingPage';
import OrgActivity from './pages/org/ActivityPage';
import OrgAnnouncements from './pages/org/AnnouncementsPage';
import AdminDashboard from './pages/admin/DashboardPage';
import AdminAnalytics from './pages/admin/AnalyticsPage';
import AdminBilling from './pages/admin/BillingPage';
import AdminDoctors from './pages/admin/DoctorsPage';
import AdminStaff from './pages/admin/StaffPage';
import AdminChambers from './pages/admin/ChambersPage';
import AdminAudit from './pages/admin/AuditPage';
import AdminSettings from './pages/admin/SettingsPage';
import AdminFaq from './pages/admin/FaqPage';
import AdminDrugs from './pages/admin/DrugsPage';
import AdminAppointments from './pages/admin/AdminAppointmentsPage';
import AdminQueue from './pages/admin/AdminQueuePage';
import AdminPrescriptions from './pages/admin/AdminPrescriptionsPage';
import AdminPatients from './pages/admin/PatientsPage';
import AdminPatientDetail from './pages/admin/PatientDetailPage';
import PlatformUsersPage from './pages/admin/PlatformUsersPage';
import PlatformOrganizationsPage from './pages/admin/PlatformOrganizationsPage';
import { PlatformOnly } from './components/PlatformOnly';
import PaymentsPage from './pages/admin/PaymentsPage';
import GatewayPage from './pages/admin/GatewayPage';
import LoginLogsPage from './pages/admin/LoginLogsPage';
import CmsContentPage from './pages/admin/CmsContentPage';
import CmsThemePage from './pages/admin/CmsThemePage';
import CmsSettingsPage from './pages/admin/CmsSettingsPage';
import { PatientDesktopLayout } from './layouts/PatientDesktopLayout';
import { PatientDesktopRoute, PatientPortalRedirect } from './pages/patient/PatientPortalPage';
import { PatientHelpRoute } from './pages/patient/PatientHelpPage';
import { PortalFaqRedirect } from './pages/shared/PortalFaqRedirect';
import { BloodLayout } from './pages/blood/BloodLayout';
import BloodHomePage from './pages/blood/BloodHomePage';
import BloodSearchPage from './pages/blood/BloodSearchPage';
import BloodKnockUsPage from './pages/blood/BloodKnockUsPage';
import BloodContactPage from './pages/blood/BloodContactPage';
import BloodGuidelinesPage from './pages/blood/BloodGuidelinesPage';
import BloodDonorRegisterPage from './pages/blood/BloodDonorRegisterPage';
import BloodDonorsPage from './pages/admin/blood/BloodDonorsPage';
import BloodRequestsPage from './pages/admin/blood/BloodRequestsPage';
import BloodContactsPage from './pages/admin/blood/BloodContactsPage';
import BloodEmailLogsPage from './pages/admin/blood/BloodEmailLogsPage';

export default function App() {
  return (
    <>
    <DarkModeToggle />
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
          <Route path="/desk/pharmacy" element={<AssistantPharmacy />} />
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
        <Route path="/lab/*" element={<Navigate to="/lab" replace />} />
      </Route>

      <Route element={<PortalAuthLayout role="org" />}>
        <Route path="/org" element={<OrgDashboard />} />
        <Route path="/org/activity" element={<OrgActivity />} />
        <Route path="/org/announcements" element={<OrgAnnouncements />} />
        <Route path="/org/doctors" element={<OrgDoctors />} />
        <Route path="/org/billing" element={<OrgBilling />} />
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
    </>
  );
}
