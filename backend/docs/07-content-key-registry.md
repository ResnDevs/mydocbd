# 07 — Content Key Registry

Complete mapping of frontend strings → CMS keys. Seed script flattens nested JSON to dot keys.

## Key naming rules

- Lowercase namespaces separated by dots
- Patient i18n: `patient.{jsonPath}` (e.g. `patient.nav.home`)
- Nav: `nav.{role}.{itemId}.label` and `nav.{role}.{itemId}.badge`
- Portal chrome: `portal.{role}.{field}`
- Public: `public.{page}.{section}.{key}`

## public.landing.*

| Key | EN seed (from frontend) |
|-----|-------------------------|
| `public.landing.badge` | Production-ready prototype |
| `public.landing.title` | One record, connected across every role of care |
| `public.landing.lede` | Doctors prescribe, assistants manage the front desk… |
| `public.landing.footer` | Connected Care · sample data uses Dhaka chambers… |
| `public.landing.portal.doctor.title` | Doctor Portal |
| `public.landing.portal.doctor.desc` | Run a clinic day end-to-end… |
| `public.landing.portal.assistant.title` | Assistant Portal |
| `public.landing.portal.patient.title` | Patient Portal |
| `public.landing.portal.admin.title` | Admin Console |
| `public.landing.cta.demo` | Guided demo |
| `public.landing.cta.site` | Public site |
| `public.landing.cta.login` | Log in |

## public.login.*

| Key | EN seed |
|-----|---------|
| `public.login.welcome.doctor` | Dr. Rezaul Ahmed |
| `public.login.welcome.assistant` | Nusrat Ara |
| `public.login.welcome.patient` | Md. Shahidul Islam |
| `public.login.welcome.admin` | Admin User |
| `public.login.otp.hint` | Demo code: 123456 |
| `public.login.phone.placeholder` | 01XXXXXXXXX |

## nav.doctor.*

| Key | EN |
|-----|-----|
| `nav.doctor.dashboard.label` | Dashboard |
| `nav.doctor.queue.label` | Queue |
| `nav.doctor.patients.label` | Patients |
| `nav.doctor.appointments.label` | Appointments |
| `nav.doctor.prescription.label` | Prescription |
| `nav.doctor.drug.label` | Drug Search |
| `nav.doctor.followup.label` | Follow-up Center |
| `nav.doctor.analytics.label` | Analytics |
| `nav.doctor.assistants.label` | My Assistants |
| `nav.doctor.ai.label` | AI Chat |
| `nav.doctor.profile.label` | Profile |
| `nav.doctor.settings.label` | Settings |
| `nav.doctor.billing.label` | Subscription |
| `nav.doctor.help.label` | Help & FAQ |

## nav.assistant.* / nav.patient.* / nav.admin.*

Same pattern as doctor. See `nav-config.ts` for EN seeds. Badges (`queue`, `followup`, `appointments`, `doctors`) stored as `nav.{role}.{id}.badge`.

## portal.{role}.*

| Key | Example (doctor) |
|-----|------------------|
| `portal.doctor.portalLabel` | Doctor Portal |
| `portal.doctor.userName` | Dr. Rezaul Ahmed |
| `portal.doctor.userRole` | Cardiology · BMDC ✓ |
| `portal.doctor.breadcrumbPrefix` | Doctor Portal |

## doctor.faq.*

| Key | EN |
|-----|-----|
| `doctor.faq.item.1.question` | How do I issue a prescription to the patient app? |
| `doctor.faq.item.1.answer` | Build a prescription, click Issue — it syncs instantly… |
| `doctor.faq.item.2.question` | Can assistants see full medical history? |
| `doctor.faq.item.2.answer` | Assistants can register patients and upload reports… |
| `doctor.faq.item.3.question` | Where is patient data stored? |
| `doctor.faq.item.3.answer` | All records are stored in Bangladesh with encryption at rest… |
| `doctor.faq.item.4.question` | How does the queue sync between doctor and assistant? |
| `doctor.faq.item.4.answer` | Queue updates in real time via WebSocket… |

## patient.* (full EN + BN from i18n)

All keys from `frontend/apps/patient-pwa/src/i18n/en.json` prefixed with `patient.`:

| Namespace | Key count | BN file |
|-----------|-----------|---------|
| `patient.nav.*` | 5 | bn.json |
| `patient.stage.*` | 6 | bn.json |
| `patient.greeting.*` | 1 | bn.json |
| `patient.home.*` | 13 | bn.json |
| `patient.medicines.*` | 9 | bn.json |
| `patient.history.*` | 16 | bn.json |
| `patient.appointments.*` | 7 | bn.json |
| `patient.profile.*` | 12 | bn.json |
| `patient.doctors.*` | 6 | bn.json |
| `patient.meds.*` | 4 | bn.json |
| `patient.alerts.*` | 9 | bn.json |
| `patient.quickActions.*` | 7 | bn.json |
| `patient.chat.*` | 14 | bn.json |
| `patient.scan.*` | 7 | bn.json |
| `patient.book.*` | 5 | bn.json |
| `patient.desktop.*` | 28 | bn.json |
| `patient.toast.*` | 1 | bn.json |

**Total patient keys: ~140 per locale**

### Sample patient keys (EN → BN)

| Key | EN | BN |
|-----|----|----|
| `patient.nav.home` | Home | হোম |
| `patient.stage.title` | Connected Care for patients | রোগীদের জন্য কানেক্টেড কেয়ার |
| `patient.medicines.title` | My Medicines | আমার ওষুধ |
| `patient.chat.disclaimer` | Answers come only from your own records… | (see bn.json) |
| `patient.desktop.openMobile` | Open mobile app | (see bn.json) |

## notifications.*

| Key | Template |
|-----|----------|
| `notifications.report.uploaded` | New report for {{patientName}} — {{reportType}} |
| `notifications.appt.pending` | Appointment request from {{patientName}} |
| `notifications.appt.confirmed` | Confirmed: {{patientName}} · {{slotAt}} |
| `notifications.rx.issued` | Prescription issued for {{patientName}} |
| `notifications.followup.due` | Follow-up due for {{patientName}} |

## ai.*

| Key | EN seed |
|-----|---------|
| `ai.patient.greeting` | Hi! I can explain your records… |
| `ai.patient.disclaimer` | Answers come only from your own records… |
| `ai.patient.fallback` | For anything about your treatment… |
| `ai.patient.qa.q1` | When should I take my medicine? |
| `ai.patient.qa.a1` | Today you have Comet XR… |

## billing.plans.*

| Key | EN |
|-----|-----|
| `billing.plans.professional.name` | Professional |
| `billing.plans.professional.price` | 4999 |
| `billing.plans.starter.name` | Starter |
| `billing.plans.starter.price` | 2499 |

## compliance.*

| Key | EN |
|-----|-----|
| `compliance.scanRx.banner` | Scanned prescriptions are saved to your history only… |
| `compliance.ai.disclaimer` | Not a substitute for medical advice |

## Web-only patient chrome (add to seed)

| Key | EN |
|-----|-----|
| `patient.chrome.homeLink` | ← Home |
| `patient.chrome.title` | Patient Portal · Mobile |
| `patient.chrome.desktopLink` | Desktop view |
| `patient.stage.allPortals` | All portals |

## Seed implementation

`backend/packages/cms/src/seed-content.ts`:
1. `flattenJson(en.json, 'patient')` → ContentEntry rows locale=en
2. `flattenJson(bn.json, 'patient')` → locale=bn
3. Manual entries for nav, portal, public, faq, notifications
4. Platform rows have `organizationId = null`; org clone on tenant create copies with `organizationId` set
