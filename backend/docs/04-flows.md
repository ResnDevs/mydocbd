# 04 — Business Flows

## 1. Tenant onboarding

1. Platform admin creates `Organization` (slug, name)
2. Seed runs: CMS content (en + bn), theme tokens, demo chambers, drugs
3. Admin invites doctors and assistants via phone/email
4. Doctors configure chambers, consultation duration, subscription plan

## 2. Staff authentication

```
User → POST /auth/otp/send { phone }
API → Redis stores code (5 min)
User → POST /auth/otp/verify { phone, code, role }
API → Validates, loads User + org, issues JWT
Assistant → GET /assistants/context (or default from link)
```

JWT payload: `{ sub, orgId, role, name }`

## 3. Patient authentication

1. `/onboarding` collects phone, profile, health, consent (copy from CMS)
2. `POST /auth/otp/send` → verify → create `Patient` + `User` role=patient
3. Redirect to `/patient` (mobile-first)

## 4. Assistant registration flow

```
Assistant → GET /patients/search?q=
  → if found: select patient
  → if not: POST /patients { name, phone, age, sex, blood }
Assistant → POST /queue/check-in { patientId, chamberId }
API → Assign token A-{n}, move to waiting
API → WS broadcast queue.updated
Doctor dashboard → sees new waiting entry
```

## 5. Queue realtime sync

- Client opens `WS /ws/queue?chamberId=&token=`
- On any queue mutation, API publishes to Redis channel
- All connected clients receive `queue.updated`
- Replaces React Query 5s polling in frontend

## 6. Appointment lifecycle

```
Patient → POST /me/appointments/request { doctorId, slot, reason }
API → Creates AppointmentRequest (pending)
API → Notification to assistant + doctor
Assistant/Doctor → POST /appointments/requests/:id/approve
API → Creates Appointment (confirmed)
Patient app → shows confirmed card (CMS copy for status labels)
Visit day → check-in → consult → complete
```

## 7. Clinical consult + prescribe

```
Doctor → GET /patients/:id/history
Doctor → GET /queue/state → POST /queue/call-next
Doctor → GET /patients/:id (vitals, allergies)
Doctor → POST /prescriptions { dx, lines[], advice }
Doctor → POST /prescriptions/:id/issue
API → PDF to S3, HistoryEvent created
API → Notification to patient (template from CMS)
API → AuditLog entry
```

## 8. Report upload

```
Assistant → POST /reports/upload (multipart)
API → Store in S3, create HistoryEvent (cat=report)
API → Notification to doctor (cat=report)
Doctor → views in patient history
```

## 9. CMS edit loop

```
Admin → PUT /admin/content/patient.home.todaysMedicines { locale: 'bn', value: '...' }
API → Creates ContentVersion, publishes
Patient app → GET /content?locale=bn&namespace=patient
API → Merges tenant override → org → platform
i18next → loads remote bundle
```

## 10. Assistant RBAC

```
Doctor → POST /assistants/invites { phone, name, chamberIds, perms }
API → Link status=pending, notification sent
Assistant accepts → status=active
On each API call → middleware checks PermissionKey for assistant context
Denied → 403 with CMS error message key
```

## 11. Follow-up SMS

```
Doctor → POST /follow-ups/:id/send-sms
API → Renders NotificationTemplate (followup)
API → SMS provider (stub logs SmsLog)
API → AuditLog
```

## 12. Subscription billing

```
Admin → configures SubscriptionPlan via CMS/settings
Org → OrganizationSubscription links plan
Payment webhook (future) → updates status
Feature flags gate teleconsult, AI, analytics tiers
```
