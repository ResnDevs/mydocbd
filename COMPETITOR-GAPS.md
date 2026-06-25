# Competitor Research & Feature Gaps

**Scope:** BD telehealth (DocTime, Praava, Maya, Tonic, Daktarbhai) + global clinic SaaS (Practo/Ray, Cliniko, SimplePractice, Jane).
**Method:** feature scan vs Connected Care current build.

## Feature matrix

| Feature | DocTime/Praava (BD) | Practo/Cliniko/SimplePractice | Connected Care today | Gap |
|---|---|---|---|---|
| Online doctor consult (video/chat) | ✅ | ✅ | ✅ Teleconsult (Daily/Jitsi) + messages | — |
| **Patient self-booking w/ real slots** | ✅ pick slot | ✅ calendar + reminders | ⚠️ defaults next-day 10am, no availability mgmt | **YES** |
| E-prescription + share | ✅ | ✅ | ✅ A4 Rx + SMS link + patient sync | — |
| **Prescription delivered by email** | partial | ✅ | ⚠️ SMS only | small |
| Medicine reminders | ✅ | — | ✅ patient PWA "mark taken" | — |
| **Medicine delivery / pharmacy** | ✅ core BD differentiator | — | ❌ none | **YES (BD)** |
| **Diagnostic/lab test booking + home collection** | ✅ core BD | partial | ⚠️ blood module + report upload only | **YES (BD)** |
| Health record timeline | ✅ | ✅ | ✅ history + reports | — |
| **Doctor ratings / reviews** | ✅ | ✅ feedback | ❌ none | **YES** |
| **Pre-visit intake forms** | partial | ✅ SimplePractice/Cliniko core | ❌ none | **YES** |
| Automated reminders (SMS) | ✅ | ✅ | ✅ 30-min reminder cron | — |
| Payments | ✅ | ✅ cards | ✅ bKash/Nagad/Rocket/SSL | — |
| Billing / invoices | ✅ | ✅ | ✅ invoices + receipts | — |
| **Waiting-room ETA for patient** | ✅ "doctor in 10 min" | partial | ⚠️ queue exists, no patient-facing ETA | **YES** |
| 2FA / account security | ✅ | ✅ | ⚠️ doctor/admin only (see B2) | fix in audit |
| i18n (Bengali) | ✅ | n/a | ⚠️ patient keys broken (B1); portal bodies EN | fix in audit |
| Multi-tenant / clinic admin | — | ✅ | ✅ strong | — |

## Proposed features (ranked: impact × fit)

### Tier 1 — high impact, fits existing schema/portals
1. **Doctor availability + real appointment slots.** Doctor defines weekly availability windows per chamber; patient books an open slot (replaces hard-coded next-day 10am). Backend `Availability` model + slot generation; patient booking UI; admin/assistant slot view. *Closes the biggest cross-competitor gap.*
2. **Doctor ratings & reviews.** Patient rates after completed appointment; doctor profile shows avg + count; admin moderation. New `Review` model + endpoints + UI on profile/booking.
3. **Waiting-room ETA in patient portal.** Surface live queue position + estimated wait from existing queue data. Read-only on patient PWA — low effort, high delight.

### Tier 2 — medium effort, strong BD parity
4. **Pre-visit intake / triage form.** Patient fills symptoms/history before appointment; doctor sees it on the chart. `IntakeForm` model + patient form + doctor view.
5. **Lab/diagnostic test booking** (extend the existing blood module pattern) with optional home-sample-collection request → assistant/admin fulfillment queue.
6. **Prescription email delivery** on issue (reuse built `email.ts`) alongside SMS.

### Tier 3 — larger / partner-dependent
7. **Medicine delivery / pharmacy order** from a prescription (needs pharmacy partner or manual fulfillment queue). Largest scope; BD differentiator.

## Notes
- Connected Care is already at or ahead of competitors on: multi-tenant clinic admin, payment-gateway breadth (bKash/Nagad/Rocket/SSL), CMS/feature-flags, prescription print+share, audit/login logs.
- Tier-1 items are the cheapest path to competitive parity and reuse existing models/portals.

## Sources
- [DocTime](https://doctime.com.bd/) · [Best telemedicine apps BD 2025](https://healtha.io/best-telemedicine-apps-in-bangladesh/) · [Praava Health](https://www.praavahealth.com/)
- [SimplePractice](https://www.simplepractice.com/) · [Cliniko](https://www.cliniko.com/) · [Practo Ray](https://www.practo.com/providers/clinics/ray)
