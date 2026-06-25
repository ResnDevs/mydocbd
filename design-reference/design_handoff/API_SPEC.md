# API Specification

REST over HTTPS. JSON. Auth via `Authorization: Bearer <access_jwt>` except auth endpoints. All list endpoints support `?page`, `?limit`, `?q`. Scope every response to the caller's role + clinic (see `ARCHITECTURE.md` → access). Errors: `{ error: { code, message } }`.

## Auth
```
POST /auth/otp/request      { phone, role? }              -> { otp_token, expires_in }   # sends SMS
POST /auth/otp/verify       { otp_token, code }           -> { access, refresh, user }
POST /auth/login            { phone, password, role }     -> { access, refresh, user } | 401
POST /auth/refresh          { refresh }                   -> { access }
POST /auth/password/reset/request { phone }               -> { otp_token }
POST /auth/password/reset/confirm { otp_token, code, new_password } -> { ok }
POST /auth/logout           { refresh }                   -> { ok }
```

## Onboarding (patient)
```
POST /onboarding/start      { phone, language }           -> { otp_token }
POST /onboarding/verify     { otp_token, code }           -> { signup_token }
POST /onboarding/profile    { signup_token, name, age, sex, blood_group, address } -> { user, access, refresh }
GET  /onboarding/match?phone=...                          -> { matches:[{clinic,doctor,visit_count}] }  # link existing records
POST /onboarding/link       { clinic_id }                 -> { ok }
POST /onboarding/consent    { agreed:true }               -> { ok }
```

## Patients
```
GET  /patients?q=&filter=(follow|recent|chronic|new)      -> [patient]      # doctor/assistant, clinic-scoped
POST /patients             { name, phone, age, sex, blood_group, address, allergies }  -> patient  # register
GET  /patients/lookup?phone=|name=                        -> [patient]      # search-or-create dedupe
GET  /patients/:id                                        -> patient (full profile + flags)
GET  /patients/:id/history                                -> [event]        # unified timeline (rx, report, appt, follow, scan)
GET  /patients/:id/medicines                              -> [active + past meds]
GET  /patients/:id/reports                                -> [report]
```

## Queue (realtime — also expose WS/SSE channel `queue:{chamberId}`)
```
GET  /queue?chamber=&doctor=                              -> { in_consultation, waiting[], completed[] }
POST /queue/checkin        { patient_id, appointment_id? } -> queue_entry (assigns token)
POST /queue/:id/call                                      -> queue_entry    # -> in_consultation
POST /queue/:id/complete                                  -> queue_entry
POST /queue/:id/skip                                      -> queue_entry
PATCH /queue/reorder       { ordered_ids:[] }             -> ok
```

## Appointments
```
GET  /appointments?from=&to=&doctor=&status=              -> [appointment]
POST /appointments         { patient_id, doctor_id, chamber_id, scheduled_at, type, reason } -> appointment
POST /appointments/:id/confirm | /decline | /reschedule  -> appointment
GET  /appointments/requests                              -> [appointment status=requested]
```

## Prescriptions
```
GET  /prescriptions/:id                                  -> prescription (+ medicines)
POST /prescriptions        { patient_id, visit_id, diagnoses[], investigations[], medicines[], advice[], follow_up_at } -> prescription(draft)
PUT  /prescriptions/:id    { ...same }                   -> prescription
POST /prescriptions/:id/issue                            -> { prescription, pdf_url }   # renders PDF, notifies patient
GET  /prescriptions/:id/pdf                              -> application/pdf
```

## Drugs
```
GET  /drugs?q=&class=                                    -> [drug (+alternatives)]
GET  /drugs/favorites                                    -> [drug]
POST /drugs/favorites      { drug_id }                   -> ok
DELETE /drugs/favorites/:drugId                          -> ok
```

## Reports / uploads
```
POST /reports/upload-url   { patient_id, filename, mime } -> { upload_url, file_key }   # signed S3 PUT
POST /reports             { patient_id, type, title, diagnostic_center, collected_on, file_key, note } -> report
GET  /reports/:id                                        -> report (+ signed view url)
```

## Follow-ups
```
GET  /follow-ups?status=(overdue|due|upcoming|completed) -> [follow_up]
POST /follow-ups/:id/remind                              -> ok    # sends SMS + push
POST /follow-ups/remind-all { status:'overdue' }         -> { sent }
```

## Teleconsult
```
POST /teleconsult/:appointmentId/token                   -> { rtc_token, room }   # see BACKEND -> video
POST /teleconsult/:id/notes { notes }                    -> ok
```

## Billing
```
GET  /invoices?status=&scope=(today|all)                 -> [invoice]
POST /invoices            { patient_id, visit_id, type, amount } -> invoice
POST /invoices/:id/collect                               -> { invoice, receipt_url }
```

## Admin
```
GET  /admin/doctors | /admin/staff | /admin/chambers      -> [..]
POST /admin/doctors       { name, phone, specialty, bmdc_reg_no, chamber_id, fee, permissions } -> doctor  # sends invite SMS
PATCH /admin/staff/:id    { is_active, role, permissions } -> user
GET  /admin/analytics?range=(7d|30d|90d)                 -> { kpis, series, breakdowns }
GET  /admin/audit?category=&from=&to=                    -> [audit_log]
GET  /admin/billing?range=                               -> { kpis, by_branch, transactions }
PUT  /admin/settings      { ...clinic settings }          -> clinic
```

## Notifications & search
```
GET  /notifications                                      -> [notification]
POST /notifications/read-all                             -> ok
GET  /search?q=                                          -> { patients[], appointments[], drugs[] }  # global search (the topbar)
```

## AI (server-side Claude — see BACKEND)
```
POST /ai/patient/chat      { message }                   -> { reply }   # grounded in caller's own record
POST /ai/doctor/chat       { patient_id, message }       -> { reply }   # grounded in that patient's record
```
