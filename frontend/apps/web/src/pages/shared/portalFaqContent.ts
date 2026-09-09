import type { PortalRole } from '@connected-care/types';

export type FaqItem = { q: string; a: string };

export const portalFaqSubtitles: Record<PortalRole, string> = {
  doctor: 'Doctor portal · MyDocBD support',
  assistant: 'Assistant desk · MyDocBD support',
  patient: 'Patient app · MyDocBD support',
  admin: 'Clinic admin · MyDocBD support',
  backend: 'Platform console · MyDocBD support',
  org: 'Organization portal · MyDocBD support',
  lab: 'Diagnostic lab · MyDocBD support',
};

export const portalFaqs: Record<PortalRole, FaqItem[]> = {
  doctor: [
    {
      q: 'How do I issue a prescription to the patient app?',
      a: 'Build a prescription, click Issue — it syncs instantly and sends a push notification to the patient.',
    },
    {
      q: 'Where does assistant initial diagnosis appear?',
      a: 'On your queue, dashboard, and pre-filled in the prescription Diagnosis field when you open Prescribe for a checked-in patient. Edit before issuing.',
    },
    {
      q: 'Can assistants see full medical history?',
      a: 'Assistants can register patients and upload reports. Only doctors can view and edit clinical history.',
    },
    {
      q: 'How does the live queue work?',
      a: 'Assistant checks in a patient → token appears on your queue within seconds via realtime sync.',
    },
    {
      q: 'Is data stored in Bangladesh?',
      a: 'Yes. All patient data is hosted in BD-compliant infrastructure with encryption at rest.',
    },
  ],
  assistant: [
    {
      q: 'How do I register a walk-in patient?',
      a: 'Open Register Patient, search for an existing record or create a new one, then check in to assign a queue token.',
    },
    {
      q: 'Why must I add initial diagnosis?',
      a: 'Reception intake helps the doctor start the visit. It appears on the doctor queue and pre-fills the prescription diagnosis field.',
    },
    {
      q: 'Can I view full medical history?',
      a: 'Assistants see demographics only. Doctors manage prescriptions, diagnoses, and clinical history.',
    },
    {
      q: 'Wrong portal or stuck on login?',
      a: 'Sign out, then open the assistant login link from All portals and use your clinic assistant phone number.',
    },
  ],
  patient: [
    {
      q: 'How do I see my prescriptions?',
      a: 'Open Medicines from the sidebar — active and past prescriptions from your doctor appear there with dose reminders.',
    },
    {
      q: 'How do I book an appointment?',
      a: 'Go to Appointments, pick an open slot, and submit a request. The clinic confirms when approved.',
    },
    {
      q: 'Can family members use my account?',
      a: 'Your clinic may link family profiles under your record. Ask reception if you need a separate patient login.',
    },
    {
      q: 'Who can see my medical records?',
      a: 'Only your clinic care team. Assistants handle registration; doctors manage clinical notes and prescriptions.',
    },
  ],
  admin: [
    {
      q: 'What can clinic admins do?',
      a: 'Manage staff, chambers, subscriptions, payments, and clinic-wide settings. Clinical work stays in the doctor portal.',
    },
    {
      q: 'How do I add a doctor or assistant?',
      a: 'Use Staff & Roles or Doctors to invite users. Assistants link to doctors and chambers from the doctor portal.',
    },
    {
      q: 'Where are audit and login logs?',
      a: 'Open Audit Logs or Login Logs under Safety in the sidebar for compliance review.',
    },
    {
      q: 'Need platform-wide settings?',
      a: 'Open Backend console from System — SMS, payments, backups, and API status live there.',
    },
  ],
  backend: [
    {
      q: 'Who should use the backend console?',
      a: 'Platform operators and technical admins — multi-tenant orgs, gateways, backups, and feature flags.',
    },
    {
      q: 'How do I check API health?',
      a: 'Open API status for live checks or API map for endpoint inventory used by smoke tests.',
    },
    {
      q: 'Where are backups?',
      a: 'Backups under Tools — export clinic data and optional database dumps for disaster recovery.',
    },
    {
      q: 'Clinic day-to-day work?',
      a: 'Doctors use /app, assistants use /desk, patients use /patient/desktop — not this console.',
    },
  ],
  org: [
    {
      q: 'What can I do as an organization owner?',
      a: 'Add and manage your doctors (up to your seat limit), see your per-seat billing, and track your subscription status.',
    },
    {
      q: 'How is my organization billed?',
      a: 'You pay a monthly fee per active doctor seat. Suspending a doctor frees their seat. The platform sets your price and subscription.',
    },
    {
      q: 'A doctor cannot prescribe — why?',
      a: 'Prescribing requires an active subscription. If your organization subscription is inactive, contact the platform administrator.',
    },
  ],
  lab: [
    {
      q: 'Why can the doctor not see the results I just entered?',
      a: 'Results are released only when they are verified. Enter the values, then use Verify & release — until then nothing is visible to the patient or the referring doctor.',
    },
    {
      q: 'Can I correct a result after verifying it?',
      a: 'No. Verification locks the results so a released report cannot change underneath the person reading it. Raise a new order for a corrected result.',
    },
    {
      q: 'Where does the reference range come from?',
      a: 'From the test catalogue, chosen for this patient\u2019s age and sex. That is why the same haemoglobin can be flagged for one patient and not another.',
    },
    {
      q: 'What is the accession number?',
      a: 'The barcode identifying the sample. It is generated when you accession the order — print it and label the tube straight away, it is what links tube to patient for the rest of the run.',
    },
  ],
};
