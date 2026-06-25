# Data Model

PostgreSQL. All tables have `id uuid pk default gen_random_uuid()`, `created_at`, `updated_at`. Soft-delete clinical rows (`deleted_at`) — never hard-delete medical data. Money in integer **poisha** (1 BDT = 100) or `numeric(10,2)`; be consistent. Phones stored E.164 (`+8801…`).

## Core entities

### clinic
Clinic group. `name`, `support_email`, `support_phone`, `default_language` (`en`|`bn`), `prescription_footer`, settings JSONB.

### chamber (branch)
`clinic_id fk`, `name`, `address`, `city`, `phone`, `hours` JSONB (per-day open/close), `status`.

### user
One row per human. `clinic_id fk`, `role` enum(`patient`,`assistant`,`doctor`,`admin`,`accountant`), `name`, `phone` (unique, login id), `password_hash` (nullable — OTP-first), `language`, `avatar_color`, `is_active`, `last_active_at`.

### doctor_profile
`user_id fk`, `specialty`, `bmdc_reg_no` (unique), `degrees`, `consultation_fee`, `signature_url`, `chamber_days` JSONB. Many-to-many `doctor_chamber` (a doctor works at several chambers).

### patient_profile
`user_id fk`, `age`/`dob`, `sex`, `blood_group`, `address`, `nid` (nullable), `allergies` text[], `chronic_conditions` JSONB[] (`{condition, since}`). `patient_code` (e.g. `P-1042`, unique, human-facing).

### patient_doctor_link
Which clinics/doctors a patient is linked to (created on registration or record-link during onboarding). `patient_id`, `doctor_id`, `clinic_id`, `linked_at`.

### appointment
`patient_id`, `doctor_id`, `chamber_id`, `scheduled_at`, `type` enum(`new`,`follow_up`,`report_review`,`video`), `status` enum(`requested`,`confirmed`,`declined`,`rescheduled`,`completed`,`cancelled`), `reason`, `requested_via` enum(`app`,`reception`,`admin`), `note`.

### queue_entry
The live queue. `chamber_id`, `doctor_id`, `patient_id`, `appointment_id` (nullable for walk-ins), `token` (e.g. `A-13`), `status` enum(`waiting`,`in_consultation`,`completed`,`skipped`), `position` int, `checked_in_at`, `called_at`, `completed_at`. Redis mirrors active queue for realtime; Postgres is source of truth.

### visit (encounter)
Created when a patient is seen. `patient_id`, `doctor_id`, `chamber_id`, `appointment_id`, `queue_entry_id`, `chief_complaint`, `vitals` JSONB (`bp`,`pulse`,`bmi`,`weight`,`hba1c`,…), `visited_at`.

### prescription
`visit_id`, `patient_id`, `doctor_id`, `diagnoses` text[], `investigations` text[], `advice` text[], `follow_up_at`, `pdf_url`, `issued_at`, `status` enum(`draft`,`issued`). Children:
- **prescription_medicine**: `prescription_id`, `drug_id`, `brand`, `generic`, `strength`, `dose` (`{m,n,e}` 1/0), `timing` enum, `duration`, `instructions`.

### drug (BD medicine DB)
`brand`, `generic`, `strength`, `form`, `manufacturer`, `drug_class`, `unit_price`, `alternatives` JSONB[] (same-generic). Plus per-doctor **drug_favorite** (`doctor_id`,`drug_id`).

### report (uploaded document)
`patient_id`, `uploaded_by fk user`, `visit_id` (nullable), `type` (lab/imaging/ecg/echo/other), `title`, `diagnostic_center`, `collected_on`, `file_url`, `findings` text, `verified` bool (scanned patient uploads start unverified).

### follow_up
Derived/scheduled review. `patient_id`, `doctor_id`, `due_on`, `reason`, `status` enum(`upcoming`,`due`,`overdue`,`completed`), reminder log.

### medicine_schedule (patient adherence)
`patient_id`, `prescription_medicine_id`, `time_of_day`, `taken_log` JSONB — powers app reminders.

### invoice
`patient_id`, `doctor_id`, `chamber_id`, `visit_id`, `invoice_no`, `type`, `amount`, `status` enum(`pending`,`paid`,`overdue`), `paid_at`, `receipt_url`.

### notification
`user_id`, `category` enum(`rx`,`report`,`appt`,`queue`,`followup`,`billing`,`staff`,`security`,`system`), `text`, `meta` JSONB, `href`, `read` bool.

### audit_log
`actor_id`, `action`, `target_type`, `target_id`, `category` enum(`clinical`,`records`,`admin`,`security`), `ip`, `meta` JSONB, `at`. Write on every clinical and admin mutation.

### ai_conversation / ai_message
`user_id`, `patient_context_id`, `surface` enum(`patient`,`doctor`), messages with `role`,`content`,`grounding` (record snapshot hash).

## Key relationships
- A **patient** has many visits, prescriptions, reports, appointments, follow-ups, invoices.
- A **visit** has exactly one prescription (0..1 while draft) and 0..n reports.
- A **prescription** has many prescription_medicines.
- A **queue_entry** belongs to a chamber+doctor and (usually) an appointment.
- **Audit log** references any entity via `target_type`/`target_id`.

## i18n
Keep a `string_translations` table or JSON resource (`key`,`en`,`bn`) for all patient-facing copy. Medicine brand names stay Latin even in Bangla UI.
