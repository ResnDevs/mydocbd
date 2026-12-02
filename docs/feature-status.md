# Feature status

Scored against the master build spec's domains. Measured from the code, not
from recollection. Updated 2026-12-01 (Phase 14 sync: measured sizes, Phases 12–13 Android and E2E, and doc inventory).

Statuses: **COMPLETE** · **IN PROGRESS** · **BARELY STARTED** · **NOT STARTED**

A domain is COMPLETE only when its models, server-side authorization, working
UI against persisted data, and checks all exist.

## Measured size

| | |
|---|---|
| Permissions in catalogue | 147 (84 job presets + 7 identity presets = 91 presets) |
| API route modules / endpoints | 63 / 667 (`docs/endpoint-inventory.md`, 0 unresolved) |
| Tenant isolation coverage | 473 / 473 in-scope endpoints exercised (`cross-tenant.test.ts` 446 cases) |
| Cross-module integrity rules | 61 read-only rules (`backend/scripts/check-integrity.ts`) |
| Web portals | 8 (`/app`, `/desk`, `/admin`, `/org`, `/lab`, `/backend`, `/patient`, `/blood`) + patient PWA |
| Android feature modules / tests | 8 feature modules; 4 Kotlin unit test files (`JsonTest`, `ActionEngineTest`, `PortalChromeTest`, `AuthFlowTest`) |
| Backend tests | vitest: 227 without a database (`npm test`), 894 against one (`npm run test:db`), plus 5 `check-*.ts` suites |
| End-to-end specs | 9 Playwright specs (`e2e/critical-path.spec.ts` + `e2e/01`–`08`) + `e2e/seed.ts` |

## Domains

| # | domain | status | evidence |
|---|---|---|---|
| 1 | Identity & access | IN PROGRESS | auth 23, admin-mgmt 21, platform 43, roles 11 endpoints. 147 permissions, 91 presets, 155 `requirePermission` call sites; the 98 remaining `requireRole` sites are identity-scoped by design. Role administration console at `/admin/roles`, covered by `e2e/08-role-governance.spec.ts`. Delegation cannot escalate (`docs/decisions/0010`) |
| 2 | Organization & facility config | IN PROGRESS | org 8, setup 3, doctor-chambers 5, branches 7. Departments/wards exist. **Branches** (Phase 10): chambers, wards, theatres, stock, cashier shifts, equipment and employees belong to one; staff (including `lab_tech` via `/admin/staff`) can be confined to theirs (`UserBranch`), every list and board narrows, a switcher picks one on web and Android, pay runs are whole-clinic only. Proven by `tests/db/branches.test.ts` (32) and four cross-tenant cases, 43 guards removed and each caught. Not yet: invoices, lab orders and appointments carry no branch, so revenue and lab worklists are clinic-wide |
| 3 | Patient registry | IN PROGRESS | patients 19 (8 tiered routes migrated to permissions; the `requireAuth` ones intentionally left, they scope inside the handler), me 23. Possible duplicates listed (same name with the same phone, or the same sex and an age within a year), newest first, and merged by `patient:merge`: every row referencing the duplicate, found from the database's own foreign keys, moves to the surviving record, the duplicate's id stays as an alias (`/patients/resolve/:id`), two logins or two current admissions are refused (`clinical-records.test.ts`; cross-tenant both directions). Duplicates are also proposed by a **similar name**: a phonetic key (`lib/name-key.ts`) that reads Md / Mohammad / মোঃ, Rahman / Rahaman / Rohman, Akter / Akhter, Salahuddin / Salah Uddin and Bangla beside English as one name, with the same sex and either the same phone or an age within a year (a similar name on a shared phone with a different sex is a family, not a pair); each pair says why. The key is stored beside the name it was computed from and refreshed where it is read, so a row from before it existed or written without it is still found. The desk's register page asks `GET /patients/similar` and shows who this might already be before creating anyone (`name-key.test.ts` 77, `patient-duplicates.test.ts` 10; 1 integrity rule). The key is blunt on purpose (Hasan and Hossain share one): it proposes to a person, it never merges. Not matched: names differing by a whole word (with and without Md), initials, nicknames |
| 4 | Scheduling & queues | COMPLETE | appointments 17, queue 9, availability 7, checkin 4; 22 staff routes migrated to permissions, `/me/*` patient routes left identity-scoped |
| 5 | Clinical records & encounters | IN PROGRESS | **Prescription sections (2026-11-17):** chief complaints (C/C), on examination (O/E: BP, pulse, temperature °F, SpO₂, respiratory rate, weight, height, findings), history, investigations (Ix) and follow-up (days and a note) are written on the doctor's prescription page with one-tap suggestions; saved with the draft, kept on issue, carried by a correction unless it corrects them, recorded in the patient's history, shown on the patient's verify page, and printed in the left column of the prescription as on paper (`prescription-sections.test.ts`, 4; 8 guards removed, each caught). prescriptions 12, clinical-docs 8, patient-health 9, intake 4, clinical notes 6: a note is a draft its author alone sees and edits, signed once by its author (`note:sign`) and never edited after, and corrected by one signed amendment naming the note and the reason (`note:amend`); the original stays readable, marked amended (`clinical-records.test.ts`; integrity rule `amended-note-has-its-amendment`). Panels on the doctor's, desk's and admin's patient pages. Prescriptions follow the same rule since 2026-11-12: only a draft is issued, an issued one is never edited, and a wrong one is corrected by a new prescription from the same doctor that names it and says why (`POST /prescriptions/:id/amend`); the original is marked amended, leaves every list of what the patient takes, and its link opens the correction; an undispensed pharmacy order follows the correction, and the patient's reminders for a dropped medicine are removed (`prescription-amend.test.ts` 9; integrity rule `amended-prescription-has-its-amendment`). Reminders are matched by medicine name, since a dose has no link to its prescription |
| 6 | Admissions & beds | COMPLETE | hospital 15; one-admission-per-bed and per-patient enforced by partial unique indexes; guards migrated to permissions with per-role HTTP parity checks |
| 7 | Laboratory & pathology | IN PROGRESS | lab 14, lab-qc 5, lab-orders 5. Collection (`specimen:collect`) → bench receipt or rejection → result → verify → release. Verifying and releasing are two authorities (`result:verify`, `result:release`): a verifier who may release does both in one step unless they hold the report, one who may not leaves it waiting, and nothing reaches the patient (`/me/lab-results`) or the clinic's doctors before release. A signed report is corrected by a new version with its reason (`result:amend`), the old one kept and marked superseded; a released report's correction goes out at once. Result entry, verification, release and amendment queue on the order's row lock. Quality control: control lots per test and level with a mean and SD, each run judged by the Westgard rules against the lot's earlier runs (1-2s warns; 1-3s, 2-2s, R-4s, 4-1s, 10x reject), the verdict stored, a chart per lot at `/lab/qc`, and a rejected control shown on that test's worksheet — shown, not enforced (`lab-report.test.ts` 13, `lab-qc.test.ts` 7, `tests/unit/lab-qc.test.ts` 12; 2 integrity rules). HL7 v2 ORU^R01 and ASTM LIS2-A2 analyser ingest (`/integrations/analyser/results`, Phase 11) and `/lab/tests` catalogue management page (`TestsPage.tsx`) are built. No reagent-lot or calibration records; QC rules that compare two control levels within one run are not applied. Since 2026-10-30 an order creates an item per test, matched to the clinic's catalogue by code or name and priced from it, so the worksheet expands panels and a lab order can be billed (`tests/db/lab-flow.test.ts`); orders placed before then have no items |
| 8 | Radiology & imaging | IN PROGRESS | `ImagingOrder` and 11 endpoints, plus billing from `/invoices/from-imaging-order` (once while the invoice stands, a partial unique index); images, PDFs and DICOM files attach once a study is performed and reach the patient only with the signed report: a doctor orders (`imaging:create`), the technician performs (`imaging:perform`), the radiologist reports and may rewrite until signing (`imaging:report`), and signs (`imaging:sign`); each step is a conditional claim on the status it leaves, so two people cannot both sign. The patient reads only signed reports, through `/me/imaging`. Pages at `/app/imaging`, `/desk/imaging` and the patient's Scans & X-rays (`imaging.test.ts` 10). Images and files are stored per study and open in an in-page viewer (zoom, pan, rotate, invert, brightness and contrast, the study's other images by arrow key); the patient sees them with the signed report. Studies bill from the price list. Report templates per modality, kept by those who sign reports, retired rather than deleted, offered in the report editor. DICOMweb PACS proxy and study viewer (`PacsStudy.tsx`, Phase 11) are built (tested against a stub; no modality worklist yet) |
| 9 | Pharmacy | IN PROGRESS | pharmacy 4, drugs 9. `POST /pharmacy/orders/:id/dispense` takes the stock items and quantities actually handed over, in the transaction that marks the order dispensed: first expiry first, never an expired batch, and a shelf short of any item refuses the whole dispense and leaves the order open. What was given is kept by item and batch (`PharmacyDispenseLine`), and `POST /pharmacy/orders/:id/returns` takes medicine back against those lines — never more than was handed over, into the batch it left from, not into one since expired, with a reason — on the stock ledger as `patient_return`. A controlled drug is not returned to stock there. Dispensing without `inventory:adjust` (the Pharmacist and Dispenser presets) hands over and moves no stock, by the 2026-10-27 decision (`pharmacy.test.ts` 14; integrity rule `dispense-returns-add-up`). The page at `/desk/pharmacy` suggests the stock item per medicine by name and offers a shelf stock-item picker (plus extra stock-item rows) for items not auto-matched. A return does not credit the patient's bill: a pharmacy order has no invoice. Earlier: Dispensing draws stock first-expiry-first-out across batches, never an expired one, through the stock ledger, and an order deducts once however often it is marked dispensed (`stock.test.ts`, `concurrency.test.ts`). A dispensed or cancelled order is final (`concurrency.test.ts`): it could be set back to pending and dispensed again, deducting twice. The older `PATCH … deductInventory` path still deducts one unit per line for clients that have not moved to the dispense route |
| 10 | Inventory & procurement | IN PROGRESS | inventory 9 endpoints: batches with expiry and supplier, an expiring-stock list and write-off, and a stock ledger every change writes (`lib/stock.ts`). Procurement 15 endpoints: suppliers; requisitions approved by someone other than whoever raised them, each filling at most one order; purchase orders drafted from a requisition or directly, issued, cancelled while nothing is received; goods receipts that lock the order, refuse more than is outstanding, put stock on the shelf and post Dr stock / Cr supplier payables in one transaction; supplier payments no greater than what is owed, posting Dr payables / Cr cash or bank; payables by supplier. Quotations: one per supplier on an approved requisition, compared cheapest first, the accepted one drafting the order and declining the rest, reopened if that order is cancelled. Returns to the supplier from a named batch the order delivered, never more than received or on the shelf, posting Dr payables / Cr stock; past what is unpaid the return is a supplier credit. Supplier contracts: a price agreed for an item over a span of dates, never two running at once for a supplier and item, and no order to that supplier (drafted or from a quote) above it while it runs. Pages at `/admin/procurement` and `/desk/procurement` (`procurement.test.ts` 19; 5 integrity rules). Sealed tenders: quotes hidden until the tender closes, none taken after, awarded by someone other than whoever recorded the quote, with a reason when not the cheapest. Physical stock counts, approved by someone other than the counter, each difference through the stock ledger (`stock.test.ts` 7). Supplier performance over a period (fill rate, returns, on-time delivery against the order's expected date, lead days). Controlled drugs: an item marked controlled (logged) is never adjusted by one person and is skipped by the expired sweep; its count moves only by receipt, dispensing, return or an approved stock count, and a register lists every movement since the mark with its balance (`credit-controlled-reports.test.ts`; integrity rule `controlled-drug-moves-by-the-rules`). Unmarking resets the register's start, logged but not refused. Stock transfers between two of a clinic's items (`inventory:transfer`): out and in together, batches keeping number and expiry, refused whole if the source is short, a controlled drug only onto a controlled item (`stock-transfer.test.ts` 11; integrity rule `transfer-in-equals-out`); page tab at Purchasing → Transfers. Goods-in inspection: a receipt line carries the quantity refused at the door and why; only accepted units reach the shelf, the payables and the order's received count, a delivery may be refused whole, and the supplier's performance shows a rejection rate (`procurement.test.ts` 23; integrity rule `order-line-rejections-add-up`). No second inspector. A count or adjustment has its own route with a reason (`POST /inventory/:id/movements`); `PATCH /inventory/:id` still accepts both halves for older clients and asks each for its own permission (`inventory:adjust`, `inventory:administer`) |
| 11 | Billing & payments | IN PROGRESS | billing 10 (guards migrated to permissions), payments 11 (SaaS subscription, deliberately left on role guards). Cashier shifts: one open per cashier (a partial unique index), every payment its cashier takes attached to it, a close that counts the drawer and records the variance against float plus cash, reconciled across cashiers by `cashiershift:reconcile`; a payment and a close cannot interleave (`clinical-records.test.ts`; integrity rule `closed-shift-balances-to-its-payments`). Credit notes (`POST /invoices/:id/credit-notes`, `invoice:void`): part or all of an issued bill taken off, numbered, with its reason; when the bill falls below what was paid the difference is refunded in the same transaction (`payment:refund`, a method) as a negative payment in the refunder's shift, so an invoice is never left overpaid; the ledger import already posts it as money out. Invoices card with payment and credit at the desk and admin billing pages (`credit-controlled-reports.test.ts`; 2 integrity rules). A clinic may set a billing policy (Settings → Billing policy; `billing` in the settings, validated on write): a credit note above an amount waits as pending, changing nothing, until someone other than whoever asked approves it — judged and refunded against the invoice as it stands then — or rejects it with a reason; a discount above a share of the bill is given only by someone holding `discount:approve`, and logged. Both are off until set (`billing-approvals.test.ts` 13). There is deliberately **no refund without a credit note**: overpayment is refused, so a refund that left the bill standing would make the patient owe the money again. `InvoicesCard` on web billing creates invoices via `POST /invoices` with an optional `discountBdt` (showing live subtotal, discount %, and net total, and surfacing `403 DISCOUNT_OVER_LIMIT` inline); the `admin` identity does not hold `payment:refund`, so a clinic administrator cannot approve a credit that returns money |
| 12 | Accounting & finance | IN PROGRESS | general ledger, 14 endpoints, adding an income statement and balance sheet (unclosed earnings shown, so it balances) and receivables aged from billing; payables come from procurement: a default chart of accounts per clinic, manual journal entries that must balance and use the clinic's own active accounts, entries never edited but undone by one reversal, a trial balance with net income, each account's ledger with a running balance, period close (`fiscalperiod:close`, forward only) that nothing may be posted into, and a repeatable import of invoice payments that posts each once. Posting and closing share a per-clinic lock. Cost centres (wards, departments) on income and expense lines, set at posting or moved afterwards until the period closes (logged), with a profit and loss by centre; bank statements imported per asset account, matched one statement line to one book line of the same amount, automatically where unambiguous, and reconciled against the statement balance. Budgets by month for an income or expense account, for the whole clinic or one cost centre, and budget against actual with the variance. Page at `/admin/ledger` (`ledger.test.ts` 19; 6 integrity rules). No multi-currency, no budget approval or revision history |
| 13 | Human resources & payroll | IN PROGRESS | 24 endpoints, adding yearly leave allowances (Bangladesh Labour Act defaults, set by HR) that a request or an approval may not overdraw, counting pending requests, and payroll withholding provident fund and tax, posted to their own payables: an employee register linked optionally to a staff account; daily attendance, never ahead of the day; leave requested by the employee (`/me/leave`) or HR and decided by someone other than the requester, approved leave becoming the days' attendance; monthly payroll worked out from salary, absences (half days at one half), approved unpaid leave and joining date, recalculable as a draft, approved by someone other than its preparer, which posts the salary cost to the ledger (refused if the books are closed) and makes the month's attendance and leave final. Every write touching a month takes that month's lock. Staff read their own approved payslips. Bank, bKash, Nagad or cash pay details per employee, the account number shown only by its ending; the bank transfer file (CSV) of an approved payroll for whoever approves payroll, each download logged. Income tax for the July-June year: approved salary plus projected months, the exempt part, the threshold by category, bands, rebate and minimum tax under the Finance Act 2024 defaults or rules HR sets, and the monthly withholding that settles it over the payrolls still to come, applied on HR's say. Pages at `/admin/hr`, `/desk/hr` and Leave & pay in each staff portal The salary and tax deducted certificate for a tax year, from approved payroll, for payroll staff and for the employee themselves, printable (`hr.test.ts` 18, `tax.test.ts` 8; 2 integrity rules). The employer's statement of tax withheld for the year, by month and employee, as figures or a CSV file (`hr.test.ts` 19). Staff loans and advances, requested by the employee (`POST /me/loans` on `MyHrPage`) or recorded by HR and approved and paid out by someone else who may approve payroll (Dr 1300 / Cr cash), recovered from each approved payroll as one more credit on its entry, never more than the pay left, repaid when the instalments reach the principal. Gratuity accrued at each approved payroll to what has been earned by the month's end (Dr 5010 / Cr 2400), settled once on leaving with the provision released and the difference to expense, under rules a clinic may set — ⚠️ the reading of the Labour Act §2(10) (every year at 45 days once service exceeds ten) needs an accountant's confirmation. Shift rosters by day and shift, optionally per ward, never a third shift in a row and never on approved leave, with leave approved later flagged; staff see their own shifts and loans (`hr-loans-gratuity.test.ts` 17, `tests/unit/gratuity.test.ts` 9; 3 integrity rules). No electronic filing to the tax office; the tax rules need an accountant's check each budget |
| 14 | Equipment & facility ops | IN PROGRESS | equipment 7 endpoints: register, a service schedule with overdue flags, faults that take an item out of service (reported by anyone with `equipment:read`), service records by the engineer (`equipment:administer`) that return it and set the next date, retirement. Pages at `/admin/equipment` and `/desk/equipment` (`equipment.test.ts` 7). Spare parts fitted in a repair drawn from stock first expiry first, through the stock ledger against the service record, refused whole when short and never a controlled drug, their batch cost added to the job; maintenance contracts (AMC, CMC, extended warranty, calibration) per item, never overlapping, flagged when expiring within 30 days, endable early with a reason; facility work orders for anything broken, on a registered item or not, reported by anyone who sees equipment, worked by engineers, closed by someone other than whoever did the work or reopened; tabs on the Equipment page (`facilities.test.ts` 14; 2 integrity rules). Downtime & reliability report (`GET /equipment/downtime`, **Downtime** tab) and custom contract early-end date picker are built. No preventive-maintenance schedule generated from contracts, no vendor call-out tracking |
| 15 | Notifications | IN PROGRESS | notifications 4, push 1, messages 5, outbox 2. Every push, and every SMS that tells a patient something (prescription link, refill, appointment booked, appointment and medicine reminders, a doctor's follow-up reminder), goes through a notification outbox: one row per event key, so a job that runs twice sends once; tried at once in the request, then retried after 1, 5, 30 minutes and 2 hours, and parked after the fifth failure with the provider's last answer. The in-app notification is still written at once. A clinic sees its messages (recipients masked) and retries a parked one on its settings page (`integration:administer`). A clinic may turn on an SMS call-out for high NEWS2 escalations and each repeat, ward and bed only, never the patient's name (`outbox.test.ts` 13, the call-out also in `observations.test.ts`; 2 integrity rules). Login and registration OTPs, the staff invitation and the provider test buttons still send directly, by design. ⚠️ Anything that fails first time is retried only when something calls `/internal/cron/reminders`, and nothing does yet |
| 16 | Reports & analytics | IN PROGRESS | dashboard 15 |
| 17 | Audit, security, compliance | IN PROGRESS | `AuditLog` model and writes exist; reading and exporting it are separate permissions; append-only enforcement unverified. Incidents (clinical, medication, fall, transfusion, equipment, infection, security, other) reported under `incident:create` and reviewed once under `incident:review` by someone other than the reporter, recording the harm found, findings and actions; reporters see their own, reviewers all; a page at `/admin/incidents` and `/desk/incidents` (`facilities.test.ts`). No root-cause analysis workflow, no regulator notification |
| 18 | Integrations & background jobs | IN PROGRESS | integrations 17, ai 3, interop 6, fhir 7. **Analysers** (Phase 11): HL7 v2 ORU^R01 and ASTM LIS2-A2 posted by an on-site bridge with a per-device key, stored unverified against the accession, refusals reported per result; the bridge itself is not built and no real analyser has been connected. **FHIR R4** read-only (`interop:read`, Interoperability Client preset): Patient, Encounter, Observation, DiagnosticReport, MedicationRequest, signed-off records only. **PACS**: DICOMweb series and rendered images through an API proxy with an SSRF guard, tested against a stub, not a real PACS; no modality worklist. Proven by `hl7-astm` (12), `analyser-ingest` (12), `fhir` (10), four cross-tenant cases; 24 guards removed, each caught |
| 19 | Blood bank | IN PROGRESS | blood-support 14 (the donor directory), and the workflow, 12 endpoints, the crossmatch now recording its method and the antibody screen (a positive screen never passed on immediate spin) and the transfusion recorded with a two-person bedside check, its end and any reaction: a unit received into quarantine with a component shelf life, crediting its donor; all five screening tests (HIV, HBsAg, HCV, syphilis, malaria) required, one reactive result discarding it; a crossmatch the server refuses to call compatible where ABO/Rh forbids it (red cells and plasma), which reserves the unit for one patient; release by a transfusion officer (`blood:release`) who did not do the crossmatch, to the patient it is reserved for, never once expired; return to stock, discard, an expiry sweep and the issuable stock by group. Every transition is a conditional claim. Pages at `/admin/blood-bank`, `/desk/blood-bank`, `/app/blood-bank` and `/lab/blood-bank` (`blood-bank.test.ts` 8, `blood-compatibility.test.ts` 8; 2 integrity rules). Group rules for every component (`lib/blood-compatibility.ts`): whole blood ABO-identical or with a note, platelets ABO-identical or plasma-compatible with a note, Rh-positive platelets to an Rh-negative patient with a note naming anti-D for a woman of child-bearing age, cryoprecipitate as plasma; a match against a note is recorded only when the note is accepted, and kept. Components prepared from whole blood (red cells, platelets, plasma, cryoprecipitate), inheriting group, donor, collection and screening, each with its own shelf life, the parent closed as processed. Fridges for red cells, platelets and plasma with their ranges; a reading out of range holds every unit inside not yet issued and notifies the blood bank officers, and a held unit is neither matched nor released until the officer keeps or discards it; fridges overdue a reading are shown. A haemovigilance report by period — transfusions, reactions by type and component, the rate per hundred, each reaction's incident and review, as a CSV — with no patient named. Every transfusion reaction raises an incident for review in the same transaction (`blood-components.test.ts` 13; 5 integrity rules). **Not clinically usable without specialist and regulatory review**: the crossmatch method and antibody screen are recorded as entered, not performed or validated by the system; the group rules and storage ranges are the published ones, unreviewed; nothing reads a temperature sensor, and no report is sent to a national haemovigilance body |
| 20 | Operation theatre | IN PROGRESS | 14 endpoints, adding the anaesthetic record (technique, ASA, airway, agents, totals) from sign in to completion with readings while it runs, and stock used in the case drawn from inventory and refused whole when the shelf is short; and 4 new permissions (`theatre:read/schedule/checklist/administer`; the checklist withheld from platform staff). Theatres; cases booked without overlaps under a per-theatre lock; the WHO surgical safety checklist (sign in, time out, sign out) recorded once per phase, in order, refusing any item answered "no", gating the start of the operation and its completion; a booking fixed once its checklist begins; cancellation frees the slot. An implant register: name, manufacturer, lot, serial, expiry and site recorded while the operation runs (an expired implant refused), and a recall search by lot or manufacturer naming each patient and phone. The recovery room: the patient received once from a completed operation with a named handover, Modified Aldrete scores while there, and discharge to a ward or home only on a latest score of 9 or more (critical care at any score). Pages at `/admin/theatre`, `/desk/theatre`, `/app/theatre` (`theatre.test.ts` 9, `aldrete.test.ts` 3; 3 integrity rules). A surgeon is not booked into two theatres at once (`theatre.test.ts` 10). The anaesthetic pre-operative assessment (ASA, Mallampati, fasting, allergies, anticoagulants, consent) is recorded before sign in, which it gates, and fixed once sign in is recorded. Utilisation over a period per theatre: booked against used minutes, cases done and cancelled, average late start and overruns (`/theatre/utilisation`); no session hours in the model, so it is use against bookings |
| 21 | Critical care | IN PROGRESS | 7 endpoints, adding fluid balance (in and out by route, totalled over a window) and ventilator settings, both on the board: observation sets on a current admission (respiratory rate, SpO2, oxygen, systolic BP, pulse, consciousness, temperature) scored with NEWS2 (SpO2 scale 1) and its response band as they are recorded, and a board of ICU, CCU and HDU patients (or every ward) ranked by the latest score. Pages at `/admin/critical-care`, `/desk/critical-care`, `/app/critical-care` (`observations.test.ts` 7, `news2.test.ts` 48 band edges; 1 integrity rule). Infusion charts: drug, concentration and each rate change until stopped, by nursing or vitals staff. A set that moves a patient up into the medium or high band notifies the admitting doctor (not one that stays there); with none recorded the nurse is told to escalate. An escalation is a record: the admitting doctor and whoever is on call for the ward at that moment (a rota kept by the ward's administrators) are notified, it shows open on the board, and a clinician answers it once with what was done. `observations.test.ts` is now 10. SpO2 scale 2 set per admission by a clinician, each set recording the scale it was scored on (`observations.test.ts` 11, `news2.test.ts` 52). An escalation left unanswered is paged again by the scheduled job (`/internal/cron/reminders`): high risk every 15 minutes, medium every hour, to those first told and whoever is on call now, at most 8 times, each repeat claimed once (`clinical-records.test.ts`). It runs only when something calls the cron endpoint, and nothing does yet. Supports clinical judgement only; opt-in escalation SMS call-out (`critical.smsCallout`, ward and bed only) built in Phase 8 |

## Cross-cutting gaps

- **Backend & E2E test coverage.** vitest at `backend/vitest.config.ts`: `npm test` runs 227 tests without a database and `npm run test:db` runs 890 against a scratch database across 665 endpoints (472/472 in-scope endpoints exercised for tenant isolation), plus 9 Playwright E2E specs in `e2e/`.

  It was added for a specific reason rather than for completeness. The check
  scripts prove who gets past a guard; they cannot see a pure function, an
  invariant over the permission data, what a handler writes *after* the guard
  said yes, or **whose** records it acts on — every one of them runs inside a
  single organisation. Everything the suites have found so far was in that blind
  spot:

  - A **clinic administrator could read and rename patients in other clinics**,
    download their report files, void their prescriptions and read
    platform-wide counts. `isPlatformAdminUser` tested
    `role === 'backend_admin' || role === 'admin'`, on the written premise that
    `admin` was "elevated platform staff". It is the *clinic* administrator: its
    preset carries the organisation bundle and deliberately not
    `platform:administer`, and every other route scopes it to its own org. Five
    endpoints inherited the mistake through that one predicate.
  - The System Owner job preset handed back the six clinical permissions
    `backend_admin` withholds.
  - `backend_admin` listed `platform:administer` twice.
  - The record-share audit trail recorded the wrong actor, and recorded nothing
    at all on revocation.

  168 parity mappings and 663 per-role probes saw none of them.
- **Authorization is mid-migration, and part of it is already finished by
  design.** 155 guard call sites use `requirePermission` — call sites, not
  endpoints: `integrations.ts` reaches 16 endpoints through one shared guard
  object, so counting endpoints inflates the figure. Of the 98 remaining
  `requireRole` call sites, across 18 files:

  | | count | status |
  |---|---:|---|
  | identity-scoped (subject resolved from the session) | 94 | **correctly role-gated — not pending** |
  | genuinely pending migration | 0 | — |
  | blocked by shape | 4 | one guard admitting staff **or** the patient themselves |

  **No authority guard is left on `requireRole`.** That claim is checked, not
  asserted: `check-guard-parity.ts` holds 168 mappings and
  `check-route-guards.ts` drives 663 per-role probes over the migrated routes.
  The last two were found by auditing the remaining call sites one by one rather
  than trusting the previous revision of this table, which had counted
  `record-share.ts`'s shared `doctorGuard` (5 endpoints) as identity because its
  sibling routes are `/me/...`, and had missed `GET /billing/gateway` in the
  middle of a file that is otherwise all subscription identity.

  The four blocked ones — `POST /patients/:id/avatar`, `POST
  /patients/:id/reports`, `PATCH /vaccinations/:id`, `GET
  /appointments/:id/teleconsult` — list `patient` alongside the clinical roles
  in a single `requireRole`. A permission cannot express "or the subject of this
  record", and the patient preset must stay empty, so migrating these means
  splitting each route in two or adding an ownership test inside the handler.
  Neither is a guard swap, so they are counted separately rather than hidden in
  the pending figure.

  Two earlier versions of this file got this count wrong — first counting all
  143 as pending, then classifying by URL shape, which missed that
  `/doctor/profile`, `/doctor/analytics` and `/doctor/follow-ups` resolve the
  caller's own record too, and that `/dashboard/<role>` *is* the portal.
  Classifying by what the handler does, rather than what the URL looks like, is
  what produced the number above. The heuristic still over-matches handlers
  that touch `request.user.sub` only for an audit field, so treat it as a guide
  and read the guard.
  Every `/me/*` route resolves the caller's own record inside the handler from
  `request.user.sub`, never from a URL parameter:

  ```ts
  const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub } });
  if (!profile) return 404;
  ```

  The authority question there — "may I read this patient's vitals?" — is
  answered by *it is my own record*, which a permission cannot express. The
  vocabulary has no notion of "mine", and the one time a read permission was put
  in the patient preset to mean "my own", it turned a staff list into something
  every patient could read. So `requireRole('patient')` is the right guard for
  these and stays.

  Nothing is pending. What remains on `requireRole` is `payments.ts` (8, whose
  handlers branch on role to decide *whose* subscription applies), `auth.ts` (4,
  own two-factor settings — a permission for "may log in" is meaningless),
  `dashboard.ts` (14, the `/doctor/*` self-service pages plus the
  `/dashboard/<role>` portal entry points, where the route *is* the portal),
  `assistants.ts` (8) and `doctor-chambers.ts` (5, own profile and own
  chambers), `ai.ts` (3, the doctor's own dictation), `reviews.ts` (1, a
  doctor's own reviews), `me.ts` (1, own push token), and 50 patient-only
  routes. All identity, none authority.

  Two deliberate **narrowings** came out of this, neither of which parity can
  see — parity only asks whether the former roles kept access:

  - `GET` and `POST /patients/:id/messages` carried `requireAuth` alone, with
    org-scoping inside the handler. Any signed-in staff member could read and
    post into any patient's thread, a laboratory technician and the clinic owner
    included. The patient branch cannot be a permission, so the route still
    carries `requireAuth` and the staff path now demands
    `message:read` / `message:reply` inside the handler.
  - `createPatientRecordShare` wrote `actorRole: 'doctor'` into the audit row as
    a literal, so a share issued by an administrator — or now by any role
    granted `recordshare:create` — was recorded as issued by a doctor. The
    actual role is passed in. Revoking a share wrote no audit row at all, which
    left the trail showing codes that look live after they were withdrawn; it
    now writes `record_share.revoked`. The required `userRole` field is what
    surfaced the two patient-side callers of the same service.
  - That same POST parsed its body *before* authorizing, so an unauthorized
    caller with a malformed body got a validation error instead of a 403 — and
    the per-role check could not see the guard at all. Authorization now runs
    first.

  Staff delegation, the audit trail, stock, pharmacy fulfilment and the
  integrations console migrated on 2026-10-27. Four findings worth keeping:

  - The `doctor` preset held **no** audit or inventory permission, yet a doctor
    reads the audit page and edits the stock cupboard today. Gating those routes
    on `audit:read` / `inventory:read` without widening the preset first would
    have locked every doctor out of both.
  - `GET /assistants` and `POST /assistants/invites` branched on
    `request.user.role` *inside* the handler to decide between "my own
    assistants" and "the whole organisation". A granted practice manager would
    have passed the guard and received an empty list. Both now ask
    `hasPermission(request, 'user:read' / 'user:administer')`, which is what the
    role test stood in for.
  - Audit export is `audit:export`, not `report:export`. Reusing the reporting
    key would have handed the audit trail to every role that exports financial
    reports, and the `doctor` preset would have had to gain `report:export` —
    which also exports the blood donor register.
  - `PATCH /pharmacy/orders/:id` takes `deductInventory`, and when set it writes
    `InventoryItem.quantity`. Dispensing medicine and writing stock levels are
    two different authorities, so the route is gated on `pharmacy:dispense` and
    the handler demands `inventory:adjust` *before* it touches the order — a
    refusal after the update would have left the order dispensed and the shelves
    unchanged. A permission that depends on a body field cannot live in a
    preHandler.

  Staff delegation, the audit trail, stock, pharmacy fulfilment and the
  integrations console migrated on 2026-10-27.
- **A patient preset must hold nothing.** The permission vocabulary has no
  notion of "my own record", so a read permission in a patient preset is always
  facility-wide. `invoice:read` there (meaning "read my invoices") would have
  turned `GET /invoices` into the whole facility's billing list for every
  patient. Patient access is identity-scoped via `/me` routes; `check-rbac.ts`
  now asserts the preset stays empty.
- **Watch for authorization inside handlers.** `lab.ts` carried a `canVerify(role)`
  enum check in the verify handler, independent of its guard. Migrating the
  guard alone would have left the Pathologist and Lab Verifier presets
  decorative. Other domains may hide the same pattern; grep for `request.user.role`
  before assuming a guard swap is sufficient.
- **Production schema drift.** 10 foreign keys missing, four stray `updatedAt`
  defaults, a `User.passwordPlain` column no code reads, a stray
  `_drug_import_chunks` table. See `project_vercel_deploy` notes.
- **Docs the spec requires — corrected inventory.** An earlier version of this
  file claimed eight were missing. That was wrong: it only ever looked at the
  top-level `docs/`, and most of them live under `backend/docs/` under different
  names.

  | spec document | status |
  |---|---|
  | `README.md` | exists (repo root) |
  | `architecture.md` | exists as `backend/docs/01-architecture.md` |
  | `database-schema.md` | exists as `backend/docs/02-domain-model.md` |
  | `workflows.md` | exists as `backend/docs/04-flows.md` |
  | `deployment.md` | exists as `backend/docs/DEPLOYMENT.md` |
  | `permissions-matrix.md` | exists (`docs/`, generated) |
  | `CLAUDE.md` | exists (repo root) |
  | `integrations.md` | exists (`docs/`) |
  | `testing.md` | exists (`docs/`) |
  | `backup-and-recovery.md` | exists (`docs/`) |
  | `decisions/` (ADRs) | exists (`docs/decisions/`) |

  Also present and not required by the spec: `backend/docs/03-api-contract.md`,
  `05-cms-and-i18n.md`, `06-migration-from-mock.md`,
  `07-content-key-registry.md`, `PRODUCTION-ENV-CHECKLIST.md`.

  Four are now genuinely missing (`testing.md` was written 2026-10-27), not eight. The spec asks for them at `docs/`;
  these sit at `backend/docs/`, which is why a top-level listing missed them.

## Next, in dependency order

1. ~~Role administration API~~ — done, and the console at `/admin/roles`.
2. Migrate endpoints from `requireRole` to `requirePermission`, domain by domain.
   Hospital (14), lab (11), billing (10), patients (8), scheduling (22) and
   clinical (18), platform (43), org (8), admin-mgmt (21), desk (5), cms (10)
   and blood-support (9) done. The identity-scoped files are finished by design.
   Note scheduling needs self-service handling first — `appointment:create` on a
   patient would otherwise let them book for anyone.
3. Widen the vitest suites: the cross-tenant harness reaches 338 of the 376 in-scope endpoints (`docs/isolation-coverage.md`, generated); most of the rest act only on the caller's own organisation. Then service-level tests per domain.
4. Pharmacy and inventory properly (batch, expiry, FEFO, ledger).
5. ~~Bank reconciliation and cost centres, the bank transfer file and annual tax, quotations and returns to supplier, budgets, the tax certificate, supplier contracts, the withholding statement, sealed tenders, stock counts~~ — done. Next: see `CHANGE_HISTORY.md`, 2026-11-12, "What is left, and how to build it".
6. Clinical review before clinical use: the blood bank serology and transfusion rules, the NEWS2 board, the surgical checklist and the anaesthetic record. Radiology needs a PACS/DICOM link (the viewer shows exported images only); critical care a scheduler that calls the cron endpoint, so the repeat alert for an unanswered escalation actually runs.
