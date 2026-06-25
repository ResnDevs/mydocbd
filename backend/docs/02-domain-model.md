# 02 — Domain Model

## Tenancy

Every business table includes `organizationId` (UUID). Platform-level tables (`PlatformContent`, `PlatformTheme`) have no org scope.

## Enums

```typescript
PortalRole = 'doctor' | 'assistant' | 'admin' | 'patient'
PermissionKey = 'appts' | 'register' | 'queue' | 'rxdraft' | 'billing' | 'reports' | 'admin'
LinkStatus = 'active' | 'pending' | 'revoked'
QueueStatus = 'arrived' | 'waiting' | 'in-progress' | 'completed' | 'skipped'
AppointmentStatus = 'pending' | 'confirmed' | 'declined' | 'completed' | 'cancelled'
AppointmentType = 'in-person' | 'video'
HistoryCategory = 'rx' | 'report' | 'appt' | 'scan'
NotificationCategory = 'report' | 'appt' | 'followup' | 'billing' | 'system'
ContentType = 'text' | 'html' | 'json'
Locale = 'en' | 'bn'
```

## Entity reference

### Tenant

| Entity | Fields (key) |
|--------|----------------|
| `Organization` | id, slug, name, supportPhone, timezone, createdAt |
| `OrganizationSettings` | orgId, settings JSON (queue, compliance, billing) |
| `ThemeTokens` | orgId, tokens JSON (maps to CSS variables) |
| `FeatureFlags` | orgId, flags JSON |

### CMS

| Entity | Fields (key) |
|--------|----------------|
| `ContentEntry` | id, orgId (nullable), locale, key, value, type, version, publishedAt |
| `FaqItem` | orgId, order, questionKey, answerKey, locale |
| `NotificationTemplate` | orgId, eventType, locale, subject, body (supports `{{vars}}`) |

### Identity

| Entity | Fields (key) |
|--------|----------------|
| `User` | id, orgId, phone, passwordHash, role, active |
| `DoctorProfile` | userId, name, spec, bmdc, init, grad |
| `AssistantProfile` | userId, name, email, init, grad |
| `PatientProfile` | userId, patientId |
| `Session` | userId, refreshToken, expiresAt |
| `OtpChallenge` | phone, code, expiresAt (Redis) |

### RBAC

| Entity | Fields (key) |
|--------|----------------|
| `Chamber` | id, orgId, name, city, address, schedule, doctorId |
| `DoctorAssistantLink` | doctorId, assistantId, chamberIds[], perms[], status |
| `AuditLog` | orgId, actorId, actorRole, action, target, detail, at |

### Clinical

| Entity | Fields (key) |
|--------|----------------|
| `Patient` | id, orgId, name, nameBn, init, age, sex, blood, phone |
| `PatientVitals` | patientId, bp, pulse, bmi, hba1c, recordedAt |
| `Allergy` | patientId, substance |
| `Condition` | patientId, name, duration |
| `HistoryEvent` | patientId, type, cat, date, doc, summary, payload JSON |
| `Prescription` | patientId, doctorId, chamberId, dx, status draft/issued |
| `PrescriptionLine` | prescriptionId, drugId, dose, timing, duration |
| `ReportUpload` | patientId, uploadedBy, type, labSource, storageKey |

### Operations

| Entity | Fields (key) |
|--------|----------------|
| `QueueState` | chamberId, currentEntryId, nextTokenNumber, paused |
| `QueueEntry` | chamberId, patientId, token, status, vitals JSON |
| `Appointment` | patientId, doctorId, chamberId, slotAt, type, status |
| `AppointmentRequest` | patientId, doctorId, reason, preferredSlot, status |
| `FollowUp` | patientId, doctorId, dueAt, status, smsSentAt |

### Formulary

| Entity | Fields (key) |
|--------|----------------|
| `Drug` | orgId (nullable for platform), name, generic, strength, form, manufacturer |
| `DrugPrice` | drugId, priceBdt |
| `DoctorFavoriteDrug` | doctorId, drugId |

### Billing

| Entity | Fields (key) |
|--------|----------------|
| `SubscriptionPlan` | orgId, name, priceBdt, features JSON |
| `OrganizationSubscription` | orgId, planId, status, renewsAt |
| `Invoice` | orgId, chamberId, amount, status, patientId? |
| `Payment` | invoiceId, amount, method, paidAt |

### Comms

| Entity | Fields (key) |
|--------|----------------|
| `Notification` | userId, cat, text, meta, unread, href |
| `SmsLog` | orgId, to, template, status |
| `AiChatSession` | patientId, messages JSON |

## RBAC matrix

| Permission | Assistant routes |
|------------|------------------|
| `register` | `/desk/register` |
| `queue` | `/desk/queue` |
| `appts` | `/desk/appointments` |
| `reports` | `/desk/upload` |
| `billing` | `/desk/billing` |
| `rxdraft` | (future assistant Rx draft) |
| `admin` | org admin actions |

API enforces permissions; frontend hides nav items but backend is source of truth.

## Demo seed organization

- Slug: `popular-diagnostics`
- Name: Popular Diagnostics Group
- Demo doctor: Dr. Rezaul Ahmed (`d-ahmed`)
- Demo assistant: Md. Rahim Uddin (`a-rahim`)
- Demo patient: Md. Shahidul Islam (`P-1042`)
- Chambers: Dhanmondi, Uttara, Gazipur, Narayanganj, Agrabad
