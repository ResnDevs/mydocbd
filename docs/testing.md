# Testing

What is actually verified in this repository, how to run it, and what is not
covered. Written against the code on 2026-11-12, not against intentions.

## The honest summary

There is a backend test runner — **vitest**, configured at
`backend/vitest.config.ts`: 227 tests that need no database (`npm test`) and 890
against a scratch database (`npm run test:db`), over the permission catalogue,
tenant isolation, record ownership, payments, concurrency and every functional
module. It is not coverage of the 562 API endpoints.

Two things about running them that were each learned from a failure:

- **Dates in a test are the clinic's dates.** The ledger and payroll judge
  "today" and "this month" in the clinic's time zone (Asia/Dhaka). A test that
  built "today" from UTC passed all day and failed between midnight and 06:00
  Dhaka, when UTC is still on yesterday: a close "through today" was really
  through yesterday, and was accepted. `ledger.test.ts` and `hr.test.ts` build
  their dates in clinic time now.
- **The database client holds one connection** (`connection_limit=1`,
  `packages/db/src/index.ts`). Two requests fired together are therefore run
  one after the other, and a "concurrent" test proves nothing about a lock. A
  lock is proved by holding it from the test's own client while the request
  runs, as the receipt, booking and contract tests do.

Alongside it are the standalone **check
scripts** that boot real dependencies — a Postgres database and, where needed, a
Fastify instance via `inject()` — assert invariants, and exit non-zero on
failure. They have caught real defects (see below). Their limits are unchanged:
they must be invoked by hand, they are not wired into CI, and `git` will happily
accept a commit that breaks them or the vitest suite.

The two cover different things, deliberately. The check scripts prove **who gets
past a guard**. The vitest tests prove the things a guard check structurally
cannot see:

- pure functions and invariants over the permission data;
- what a handler **records** after the guard has said yes — where the
  record-share audit defect lived;
- **whose** records a handler acts on. Every check script runs inside one
  organisation, so a handler that forgets `organizationId` passes all of them.
  That blind spot was hiding a clinic administrator's ability to read and rename
  patients in other clinics.

All of those were invisible to 168 parity mappings and 663 per-role probes.

Treat the table below as the ceiling of current confidence.

## What runs

| suite | checks | covers |
|---|---:|---|
| `backend/scripts/check-rbac.ts` | 30 | permission catalogue, preset seeding and idempotence, grant expiry in both directions, role deactivation, duplicate-slug rejection at the database, separation of duties, the patient preset staying empty |
| `backend/scripts/check-roles-api.ts` | 28 | the role administration API over HTTP: the authorization boundary, 403 payload naming the permission, duplicate names, unknown permission keys, and four cross-tenant isolation cases |
| `backend/scripts/check-route-guards.ts` | 663 | every migrated route driven per identity role, compared against its pre-migration role tier; delegation end-to-end; the accepted-widenings register |
| `backend/scripts/check-guard-parity.ts` | 168 mappings | that no `requireRole` → `requirePermission` swap revokes access, checked against the seeded presets before any code changes |
| `backend/scripts/check-body-validation.ts` | 12 | that handlers which once cast `request.body` now reject a malformed body with 400, and that no prescription row is created without a `patientId` |
| `backend/tests/unit/rbac-catalog.test.ts` | 12 | catalogue invariants: unique keys, key shape, sensitivity on the destructive and high-risk acts, presets referencing only real permissions, the patient preset staying empty, and the clinical withholding applying to platform-tier **job** presets as well as the identity |
| `backend/tests/unit/blood-compatibility.test.ts` | 8 | the ABO/Rh tables the crossmatch enforces, written out from the standard charts: every red-cell, whole-blood, plasma, cryoprecipitate and platelet donor-recipient pair (compatible, acceptable with a note, or incompatible), the anti-D note for Rh-positive platelets to an Rh-negative woman of 12 to 50, and no decision without a recorded group or a known component |
| `backend/tests/unit/name-key.test.ts` | 77 | the phonetic name key, as tables written from a Bangladeshi front desk: 55 pairs of spellings that are one name and must share a key (Mohammad and Mosammat in full, short and in Bangla; vowels and doubled letters; kh, th, ch, z/j, v/bh; spacing and titles; Bangla beside English, with nukta letters either way) and 19 pairs of different names that must not (Karim and Rahim, Mahmud and Mohammad, Ali and Li, Chan and Khan); nothing for a name with no letters; and its known limit (Hasan and Hossain share a key) stated as a test |
| `backend/tests/unit/news2.test.ts` | 52 | NEWS2 (SpO2 scale 1) at every band edge of the published chart, the sum, the single-parameter red flag and the response bands; and SpO2 scale 2 at the edges of the published chart, above-target saturation scoring only on oxygen |
| `backend/tests/unit/tax.test.ts` | 8 | salary income tax under the Finance Act 2024 defaults: the exempt third and its cap, the threshold by category, each band, the rebate never below nothing, the minimum tax, the open top band, a clinic's own rules, and the July-to-June months |
| `backend/tests/unit/aldrete.test.ts` | 3 | the Modified Aldrete score: five items of 0 to 2 summed, a score outside that refused, and leaving recovery for a ward or home at 9 or more, for critical care at any score |
| `backend/tests/integration/setup-routes.test.ts` | 13 | that the three unauthenticated setup endpoints refuse in production without `SETUP_SEED_KEY`, refuse a wrong or repeated key, and that the key comparison is constant-time over unequal lengths |
| `backend/tests/db/cross-tenant.test.ts` | 445 | two organisations with identically shaped data: every id-taking read and write is attempted against the far tenant's records, every list endpoint is checked for its rows, and the far records are re-read to prove nothing changed. The far tenant's fields carry a marker string and the assertion is on the whole response body, so a leak through a nested include fails too. Found a clinic administrator reading and renaming patients in other clinics. With `ISOLATION_COVERAGE_OUT` set it records the routes its cases reach; `npx tsx scripts/isolation-coverage.ts --write` (from `backend/`, scratch `DATABASE_URL`) turns that into `docs/isolation-coverage.md` |
| `backend/tests/db/record-share-audit.test.ts` | 8 | that a share records the role that issued it, that revocation is audited at all, that neither crosses a tenant boundary, that codes carry 50 bits, and that an outside lookup or import is recorded in the patient's own clinic. Verified to fail against the pre-fix code |
| `backend/tests/db/record-ownership.test.ts` | 21 | teleconsult join, avatar and report upload, vaccination edit: a patient reaches only their own record, staff only their own clinic's, and a `patientId` in the body or path is never taken as the caller's identity; a report's file served to its patient and the clinic's staff and not to another patient, a report's storage key never handed out, and an avatar or logo served only to the clinic that holds it and never a report's file |
| `backend/tests/db/privilege-escalation.test.ts` | 28 | that a clinic administrator cannot confer platform authority or raise their own, by preset, by a role they build or by editing one they hold; that platform authority needs the platform identity; that a key held unscoped is not narrowed by a ward-scoped grant; that a clinic administrator cannot read or rewrite the platform's integrations, while platform staff can and their saves are audited; and that an administrator cannot change the owner's account, or the email — the recovery contact — of an account holding permissions they lack; and that the organisation settings API neither returns nor replaces the server-held keys (TOTP secrets, integration credentials, signature keys) |
| `backend/tests/db/payment-integrity.test.ts` | 14 | that a payment is marked paid only on what SSLCommerz says about **that** payment: the IPN ignores the status it is posted, a val_id for another transaction or a smaller amount is refused (by the IPN, by `/billing/confirm` and by the operator's `/billing/verify`), a replay does not restart the month, the form-encoded IPN is parsed, and demo checkout neither completes a live payment nor runs where `ALLOW_DEMO_PAYMENTS` says no. Every refusal fails against the pre-fix code; the passing exceptions are the intended demo path and the operator's own-val_id case |
| `backend/tests/db/concurrency.test.ts` | 20 | that payments, voids, stock movements, dispensing, bookings and approvals stay consistent when requests arrive together: nine cases fire requests at once, four hold the record in a competing transaction so each lock is shown to be needed; that a dispensed or cancelled pharmacy order is final, a voided prescription cannot be issued and a second issue is refused; and, each with the record held, that an issue, an edit of a draft being issued and a lab verification wait and are then refused |
| `backend/tests/db/organization-delete.test.ts` | 3 | that the platform can delete a clinic that has admissions, bed transfers, appointments and ledger postings with a reversal, and still refuses without the confirmation; and that a deleted clinic's own drugs go with it rather than into the global catalogue |
| `backend/tests/db/integrity-check.test.ts` | 2 | that every rule of `scripts/check-integrity.ts` finds a planted violation and reports nothing for a consistent organisation |
| `backend/tests/unit/lab-qc.test.ts` | 12 | the Westgard multirule for one control level followed run after run, each rule at its edge (a control exactly on a limit has not broken it): 1-2s warns; 1-3s, 2-2s, R-4s, 4-1s and 10x reject; the most serious rule is the one named; an earlier rejection does not reject the next run |
| `backend/tests/db/prescription-amend.test.ts` | 9 | correcting an issued prescription: a correction that names the original and says why, the original marked amended and otherwise untouched; the old link answering with the correction, and with nothing once the correction is voided; a reason and a medicine required; only an issued prescription, only once, only by the doctor who issued it; an amended one not voidable; the pharmacy order moved if not yet dispensed and left if it was; the dropped medicine's untaken doses removed and taken ones kept; two corrections at once giving one (the row held) |
| `backend/tests/db/lab-report.test.ts` | 13 | a report from tube to patient: a verifier without release authority signs and the report waits, unseen outside the bench, until someone who may release does so, once; a verifier with it does both unless they hold; nothing unverified released; a patient sees only their own released reports; results arriving during a verification refused (the row held); a correction as a new signed version with its reason, the old one superseded and kept, readers shown only what stands, a held report staying held, two corrections at once becoming two versions; the sample drawn by the collector and received by the bench as the same tube, a rejected one taking no results until another is collected, none taken or rejected once the report is signed |
| `backend/tests/db/lab-qc.test.ts` | 7 | control lots set up for this clinic's tests, once per lot and level, by those who may record and read by those who may read; mean and SD fixed once a run was judged against them; retired and expired lots taking no run; each run judged against the earlier runs of its own lot and the verdict kept; a run waiting for one in progress on the lot and judged with it (the lot held); a rejected latest control shown on that test's worksheet until a run passes, without blocking result entry |
| `backend/tests/db/lab-flow.test.ts` | 4 | that a lab order creates an item per test from the clinic's own catalogue, that the worksheet expands a panel into its members, and that the order bills at catalogue prices |
| `backend/tests/db/settings-writes.test.ts` | 2 | that writes to the organisation settings keep each other: ten patients saving preferences at once, and a write arriving while another holds the row |
| `backend/tests/db/pharmacy.test.ts` | 14 | dispensing by quantity: what was handed over taken soonest-expiry-first and recorded by item and batch; the whole dispense refused when one item is short, the order left open; never an expired batch; once per order; no stock moved by someone without stock authority; only this clinic's stock; the stock item suggested per medicine; the older one-unit deduction recording what it took. Medicine brought back: into the batch it left from, on the ledger, against its dispense line; never more than was handed over; a reason, the stock authority, a dispensed order and a line of that order required; not into a batch since expired; not for a controlled drug; two returns of the last of a line giving one (the order held) |
| `backend/tests/db/stock-transfer.test.ts` | 11 | a transfer between two of the clinic's own items: out of one and into the other with batches keeping number, expiry and cost, on both ledgers; into an existing batch and with unbatched stock; refused whole when the source is short of usable stock; refused on a batch-number clash with a different expiry; two different items of this clinic, by someone who may transfer; a controlled drug only onto a controlled item; crossing transfers both landing without deadlock; waiting on a movement in progress (the item held). A movement as a count or a change with its reason; none on a controlled drug; and each half of `PATCH /inventory/:id` asking for its own permission |
| `backend/tests/db/stock.test.ts` | 7 | batches and the ledger: dispensing first-expiry-first-out and never from an expired batch, the expiring list and write-off, a batch received twice, counts and losses as ledger adjustments, and a pharmacy dispense traced to its order; the ledger adds up to the count throughout; physical stock counts approved by someone other than the counter, once, each difference through the ledger, the difference found rather than the number counted applied, and a count the shelf can no longer meet refused whole |
| `backend/tests/db/equipment.test.ts` | 7 | equipment: the first service falls due one interval after purchase, overdue listing, a fault from anyone with read access takes the item out of service, only the engineer records service, a repair that did not fix it leaves it out, one that did returns it and resets the date, retired equipment takes nothing |
| `backend/tests/db/imaging.test.ts` | 10 | radiology as the four people who do it, with images attached once performed and reaching only the patient they belong to once signed, billing once while the invoice stands, and nothing attached to another clinic's study: ordered and on the worklist, not reportable before it is performed and performed only by a technician, a report rewritable until signed, hidden from the patient until signed, signed once by a radiologist (two concurrent signs give 200 and 409) and final after, released to its own patient and no other, cancellable only before anyone acted |
| `backend/tests/db/ledger.test.ts` | 19 | the general ledger, with an income statement and a balance sheet that balances over any period and receivables aged from billing: the default chart, entries refused unless they balance and use the clinic's own accounts in use, the trial balance and an account's running balance, one reversal of an entry (two concurrent give 201 and 409) and never of a reversal, invoice payments imported once however often or concurrently the import runs and never another clinic's or a voided invoice's, a period closed forward only that nothing lands in, and a post that waits on a close in progress and is then refused; cost centres kept by the accountant, tagged at posting and never another clinic's or a retired one, moved after posting only until the period closes and logged, carried by a reversal; a bank statement imported for an asset account, unambiguous lines matched automatically and a doubtful pair left alone, one statement line to one book line of the same amount (two matches at once give 200 and 409), and the reconciliation that agrees with the statement balance; budgets set month by month on income and expense accounts only, a month set again replacing it, and the report measuring a whole-clinic line against all of the account's postings and a cost centre's against its own |
| `backend/tests/unit/gratuity.test.ts` | 9 | gratuity under the Labour Act 2006 §2(10) as read here: completed months, nothing before the first completed year, 30 days' basic a year, 45 for every year once service exceeds ten (exactly ten does not), a clinic's own numbers, whole taka; and the provision earned month by month, before vesting too |
| `backend/tests/db/hr-loans-gratuity.test.ts` | 17 | loans approved by someone else who may approve payroll (never the recorder or the borrower), paid out on the ledger, recovered instalment by instalment until repaid with each instalment credited to the loan; a recalculated draft keeping one set of instalments and never counting its own earlier ones; nothing taken for a loan not approved or rejected; never more than the pay left; an advance in one; reasons and amounts checked; a paid-out loan not rejectable; refused whole into closed books. Gratuity accrued at each approved payroll to what was earned by the month's end, a basic cut releasing part of it; settled once on leaving with the provision released, the owed paid and the difference to expense, nothing before the first year, never by the one leaving or for a future date; a settlement and a payroll approval for one employee not both acting (the employee held). Rosters: no third shift in a row counting a night into the morning, not twice, not on approved leave, not for someone inactive or on another clinic's ward, written by whoever keeps wards, leave after the fact shown, two schedulers at once (the employee held) |
| `backend/tests/db/facilities.test.ts` | 14 | spare parts drawn from stock with the repair, first expiry first, on the ledger against the service record, their batch cost on the job; short of any part nothing recorded; never a controlled drug or another clinic's item; offered to engineers from the shelf. Maintenance contracts never overlapping on one item (one ended early frees the rest of its term), refused for retired equipment or backwards dates, running, expiring or ended. Work orders reported by anyone who sees equipment, assigned, started and marked done by engineers, closed only by someone else or reopened (clearing who did it), cancelled only before work starts, urgent first, done only from assigned or in progress. Incidents reported (never in the future, only this clinic's patient or equipment), seen by the reporter or by reviewers, reviewed once by someone other than the reporter even when they hold the review permission; a transfusion reaction raises exactly one, recorded with the transfusion or added later |
| `backend/tests/db/hr.test.ts` | 19 | human resources as the people who use it, with leave allowances that count pending requests, are checked year by year and again at approval, and payroll withholding provident fund and tax posted to their own payables: an employee register only HR keeps and only to staff accounts, attendance never ahead of the day, leave requested by the employee and decided by someone else (two concurrent approvals give 200 and 409) and written into attendance, payroll worked out from absences, half days, unpaid leave and the joining date and recalculated as a draft, approved only by someone other than its preparer and never into closed books, posting Dr Salaries / Cr Salaries payable and freezing the month, payslips shown only to their own employee, and an attendance change that waits on an approval in progress and is then refused; bank details shown only by their ending, the bank transfer file of an approved payroll to its approvers alone (logged, incomplete details left out, a formula-looking cell made text), and the year's income tax projected over unpaid months, withheld over those still to come, by category and rebate, under rules HR may set; the tax deducted certificate listing each approved month's pay and tax for the year, to payroll and to the employee themselves, from approved payroll only; the employer's statement of tax withheld for the year, approved payroll only, as figures or a file |
| `backend/tests/db/procurement.test.ts` | 23 | procurement as the people who do it: suppliers kept by their administrators, a requisition approved once by someone other than whoever raised it and ordered once, nothing received against a draft, goods received into stock and the ledger together and never more than ordered, a receipt that waits on one in progress on the same order, a receipt into closed books refused with the stock untouched, payment no greater than what is owed, and cancellation that frees the requisition; returns to the supplier from a batch this order delivered, never more than the line received or the batch holds, off the shelf and the payable together and a credit once paid; quotations one per supplier on an approved requisition, compared cheapest first, accepted into one order (two acceptances at once give 201 and 409) with the rest declined, lapsed ones refused, and reopened when the order is cancelled; supplier contracts kept by the supplier administrators, never two running at once for a supplier and item (a second waits on the first under the contract lock and is then refused), an order drafted or accepted from a quote refused above the contract price, and nothing held to an ended contract; tenders sealed until they close (who quoted, never what), no quote after, the award by someone other than whoever recorded the quote and with a reason when not the cheapest, and no sealing once quotes were taken openly; goods-in inspection: only accepted units on the shelf and the books, refused units recorded against the order line with a reason and still to be delivered, a delivery refused whole leaving the order as it was, and the supplier's rejection rate |
| `backend/tests/db/blood-bank.test.ts` | 8 | a unit from collection to transfusion, with a positive antibody screen never passed on immediate spin and the transfusion recorded once with a two-person check: received into quarantine with its shelf life and its donor credited, never released from quarantine, discarded on any reactive screening test, a "compatible" crossmatch refused where the groups forbid it and reserving a unit for one patient only (two at once give 201 and 409), released once by a transfusion officer who did not crossmatch it and only to the patient it is reserved for now, never expired, and another clinic's stock untouched by this clinic's stock count and expiry sweep |
| `backend/tests/db/blood-components.test.ts` | 13 | a crossmatch against a group note refused until the note is accepted, then kept; plain ABO-identical platelets; platelets not plasma-compatible refused; anti-D named for a woman of child-bearing age; whole blood and cryoprecipitate rules. Components from whole blood taking its group, donor, collection, screening and status, with their own shelf lives, the parent processed and never split twice; refused for other components, issued or expired units, beyond the volume, twice the same component, a stale component, or a unit number in use. Fridges by kind; a unit stored only in one of its kind; a reading out of range needing what was done, holding every unit not yet issued and notifying the officers (not the bench); a held unit neither matched nor released; keep or discard by the officer, once, deciding every open hold on the unit; fridges overdue a reading; a fridge with units not taken out of use. The haemovigilance report's counts, rate, rows without patient names, CSV and permissions |
| `backend/tests/db/outbox.test.ts` | 13 | the notification outbox: one row per event key, sent at once and dated; a just-queued row sent even when its rounded time reads a moment ahead; 1, 5, 30 minutes and 2 hours between failures, parked after the fifth with the last error, never drained before it is due; retried once the provider answers; two drains together sending each message once; a late failure never undoing the attempt that followed; an appointment reminder and a medicine reminder each sent once however often the job runs; notifyUser's push queued for the user's own clinic, waiting when the provider is down. The escalation call-out: off, medium and high, once per repeat and person, ward and bed only. What a clinic sees: its own messages, recipients masked, a parked one retried, nothing else retried, nothing without the permission |
| `backend/tests/db/patient-duplicates.test.ts` | 10 | duplicates proposed by a similar name: spellings of one name (Md / Mohammad / Muhammed, Rahman / Rahaman / Rohman, Bangla beside English) paired on the same phone and sex or the same sex and age, each with its reason; a family on one phone left alone; the exact name as before; never across clinics (the other clinic's row keyed and sorted to be listed); names with no letters never paired. The stored key set on registration and rename, filled where missing and corrected where the name has changed, this clinic only, in bounded batches. Before registering: who this resembles by phone or by sex and an age within a year and no further, a row never keyed still found, only this clinic's, permission needed; a registration made anyway told what it resembles, not itself |
| `backend/tests/db/branches.test.ts` | 31 | two branches in one clinic and a member of staff confined to one: every list and board that carries a branch (stock, wards, beds, overview, theatres and utilisation, equipment, employees, attendance, gratuity, rosters, cashier shifts, chambers) shows them only theirs; the switcher narrows and refuses a branch that is not theirs or another clinic's; records in the other branch are not found by id, its queue and its stock cannot be reached; creates go to a branch the caller may use and not to a closed one; pay runs are refused to them; they cannot manage branches or assignments, their own included; a deactivated branch leaves its staff with nothing; the database trigger fills the default branch and refuses another clinic's |
| `backend/tests/db/analyser-ingest.test.ts` | 12 | device keys shown once and kept as a hash, refused when missing, wrong or revoked, revoked only by their own clinic; HL7 and ASTM results stored unverified with the catalogue's flags, replacing only the tests reported; another clinic's accession, a rejected specimen, an unknown code, an X status and a verified report each refused with a reason; an unreadable message answered 400 with a reject ACK; the PACS saved per clinic with its password never returned, series and images served through the API with the clinic's credentials and a UID that is a path dropped; the production address guard against private, loopback and link-local addresses, plain http and credentials in the URL |
| `backend/tests/db/fhir.test.ts` | 10 | read-only FHIR R4: the CapabilityStatement; refused without `interop:read`, a clinic administrator included; the clinic's own patient read and searched; another clinic's patient not found and its records never in a bundle; clinical searches need a patient; encounters from admissions and appointments; vital signs with LOINC and only released lab results; only released lab and signed imaging reports; only issued prescriptions |
| `backend/tests/db/prescription-sections.test.ts` | 4 | chief complaints, examination, history, investigations and follow-up: saved with a draft, left alone by a save that omits them, kept on issue, shown on the patient's link and in the history event; carried by a correction unless it corrects them; refused when they are not readings a patient can have (blood pressure that is not "120/80", a pulse of 900, Celsius where Fahrenheit is asked, unknown examination fields, follow-up of 0 or 900 days, empty complaints, more than 40 investigations); and held to the follow-up range by the database |
| `backend/tests/db/report-ocr.test.ts` | 5 | a lab report read with no AI model configured: a photographed report through Tesseract OCR, every result unconfirmed and flagged from its printed range, page furniture skipped, the read text kept; a misread line left out rather than reported wrong; a PDF read from its text layer; a scan saved as PDF refused with what to upload instead; a page with no results kept for the reviewer |
| `backend/tests/unit/report-text.test.ts` | 7 | results out of report text: column orders, lakh-grouped counts, H/L and starred flags, one-sided and "Up to" ranges, two-word units, qualitative results; names, dates, ages, sentences and OCR misreadings ("1.4" read as "I 4") never become results |
| `backend/tests/unit/hl7-astm.test.ts` | 12 | the HL7 v2 and ASTM parsers: delimiters from the message, escapes, MLLP and LIS2-A2 framing, checksums (one worked by hand), records split across frames, and refusal of malformed messages |
| `backend/tests/db/billing-approvals.test.ts` | 13 | the clinic's billing policy: a credit note above the threshold recorded as pending and changing nothing until someone other than whoever asked approves it, once; at or under the threshold straight onto the bill; a rejection with its reason leaving the bill as it was; a refund worked out at approval against the invoice as it then stands, needing the refund permission; a credit refused at approval when the bill no longer has room; one pending credit at a time; two approvals at once applying it once (the invoice held); a note decided only under its own invoice; no approval at all without a policy. A discount above the limit given only by someone holding `discount:approve`, logged, the limit itself within it, none without a policy, measured after clamping; and the policy set through the settings, validated on the way in, by whoever administers the clinic |
| `backend/tests/db/credit-controlled-reports.test.ts` | 11 | credit notes that lower an issued bill, numbered, refused on a draft or a void invoice or beyond what is left; a credit on a paid or partly paid bill refunds exactly what it no longer covers, only with `payment:refund` and a method, as a negative payment in the refunder's open shift; three at once never over-credit, and a credit waiting on a held invoice decides on the bill as it is after (held-lock); a paid invoice is put right by credit where void is refused. A controlled drug marked once (logged), never adjusted by one person nor swept out when expired, moved by a count someone else approves, and listed on the register from the mark with its balances. Supplier performance (fill, returns, on-time, lead days; cancelled orders left out) and theatre utilisation (booked against used, late starts, overruns) |
| `backend/tests/db/clinical-records.test.ts` | 15 | clinical notes a draft only its author sees, edits, signs or discards, fixed once signed, corrected by one signed amendment with its reason (three at once leave one); radiology report templates kept by those who sign, unique per modality and retired rather than deleted; cashier shifts one open per cashier, every payment its cashier takes attached to it and nobody else's, closed only by its cashier with the variance against the count, a payment made while a close holds the shift landing outside it (held-lock), reconciliation by the accountant only; duplicate patients found by name with the same phone or the same sex and near age, merged with every row moved, the old id kept as an alias and a doctor's review kept once, and two current admissions refused; an unanswered escalation paged again after its interval to the on-call too, once per run however many overlap, and not after it is answered or past the limit |
| `backend/tests/db/theatre.test.ts` | 10 | the operating theatre, with the anaesthetic recorded from sign in to completion and theatre stock refused whole when the shelf is short: theatres kept by the theatre manager, bookings without overlaps (two at once give 201 and 409, and a booking waits on one held in progress and is then refused), sign in refused until the pre-operative assessment is recorded with consent confirmed, that assessment fixed once sign in is recorded, the checklist recorded in order and refused on any item answered "no" or a wrong "not applicable", no start before sign in and time out, no completion before sign out, a booking fixed once its checklist begins, and a cancelled case freeing its slot; implants recorded only while the operation runs, an expired one refused, and a recall by lot or manufacturer naming the patient; the recovery room receiving a patient once from a completed operation, Modified Aldrete scores while they are there, a ward or home discharge refused under 9 and unscored, critical care at any score, and one discharge when two try together; one surgeon in one theatre at a time, however the name is typed, a cancelled case freeing them |
| `backend/tests/db/observations.test.ts` | 11 | fluid balance over a window and ventilator settings on a current admission, shown on the board; observation sets scored as they are recorded, only on a current admission, refusing out-of-range values and patients, and the critical-care board ranked by the latest score, leaving general wards off unless asked; an infusion charted through its rate changes until it stops (two stops at once give 200 and 409), and the admitting doctor alerted when a set moves the patient up into an urgent band, not while it stays there; the ward's on-call doctors kept by whoever runs the ward and only from this clinic, the on-call doctor told of an escalation (nobody once the shift has ended), the escalation open on the board until a clinician answers it, once (two answers at once give 200 and 409); SpO2 scale 2 set by a clinician on a current admission, later sets scored on it and earlier ones keeping their own |
| `backend/tests/db/two-factor.test.ts` | 5 | that turning 2FA off turns it off, that every enrolled role is challenged (the platform owner included), that setup cannot be restarted over an enabled secret, that a code is accepted once, and that secrets stay out of the organisation settings |
| `backend/tests/integration/cron-routes.test.ts` | 8 | that the reminders cron is closed without `CRON_SECRET`, refuses a missing or wrong secret, runs both jobs for the right one, and still runs medicine reminders when appointment reminders fail |
| `backend/tests/unit/serverless-guards.test.ts` | 5 | that backups refuse on Vercel before touching the database, and that `/health` reports storage as an upload on that host would find it |
| `backend/scripts/check-integrity.ts` | 61 rules | **read-only**: lists stored rows that break a cross-module rule. The one check script that may be pointed at production |
| `scripts/check-hospital-invariant.sh` | 1 | a bed holds at most one patient, and is reusable after discharge — enforced by a partial unique index, proven by concurrent requests |
| `scripts/check-production-ready.mjs` | — | pre-release configuration checks |
| `scripts/smoke-test.mjs` | — | smoke pass against a running deployment |
| `e2e/critical-path.spec.ts` | 1 spec, 55 lines | Playwright, one critical path |
| `e2e/01-*.spec.ts` – `08-*.spec.ts` | 8 specs + `e2e/seed.ts` | Phase 13 Playwright E2E suite: clinical flow, billing/credit/shift, critical care escalation, procurement, lab verify/release, theatre checklist/recovery, two-person payroll approval, and role grant/escalation refusal |
| Android | 4 Kotlin test files | `JsonTest`, `ActionEngineTest`, `PortalChromeTest`, `AuthFlowTest` |

### Running them

The vitest suites split by whether they touch a database, so the fast half runs
anywhere:

```bash
npm test                 # unit + HTTP-level: no database, no setup
DATABASE_URL=... npm run test:db
npm run test:watch
```

`npm test` deliberately excludes `backend/tests/db/`. Those write to whatever
`DATABASE_URL` points at, so they are a separate script you opt into rather than
something that runs by accident against the wrong connection.

The check scripts need a scratch database. Never point them at production: they
create and delete organisations, users and patients.

```bash
createdb mydocbd_rbac
cd backend
export DATABASE_URL="postgresql://$(whoami)@localhost:5432/mydocbd_rbac"
export JWT_SECRET=check-secret
npx prisma migrate deploy --schema packages/db/prisma/schema.prisma
npx tsx scripts/seed-rbac.ts

for s in check-rbac check-roles-api check-route-guards check-guard-parity check-body-validation; do
  npx tsx "scripts/$s.ts" || echo "FAILED: $s"
done
```

Typecheck separately, and check the **exit code** rather than the output:

```bash
cd backend/apps/api && npx tsc --noEmit
```

Piping `tsc` through `head` reports success even when it printed errors —
`head` exits 0. That mistake nearly shipped a broken build during the
permission migration.

That command covers `apps/api/src` and nothing else: it is the only tsconfig in
the backend. `backend/scripts/` and `packages/db/src/` are run by `tsx`, which
strips types without checking them, so a type error in a check script or in the
permission catalogue compiles and runs. Until they have a project of their own,
check them explicitly:

```bash
cd backend && npx tsc --noEmit --strict --target ES2022 --module NodeNext \
  --moduleResolution NodeNext --esModuleInterop --skipLibCheck \
  scripts/check-*.ts packages/db/src/rbac/*.ts tests/*/*.ts
```

Read only the `scripts/` and `packages/` lines of that output. Pulled in this
way the API sources lose the ambient plugin types their own tsconfig supplies,
so `request.file` and `web-push` report errors that the real build does not
have.

Android: `npm run android:test`. Playwright: see `e2e/`.

## Why these particular checks exist

Each was written because something was wrong, and each found something its
author did not expect:

- **`check-guard-parity`** caught 19 permission mappings that would have revoked
  access — including one that locked every clinic admin out of the bed board.
- **`check-route-guards`** caught the three *widenings* parity structurally
  cannot see: the bench worklist opening to every doctor, and `invoice:read`
  turning the staff invoice list into something every patient could read.
- **`check-rbac`** asserts the patient identity preset holds nothing, because a
  read permission there is always facility-wide — the vocabulary has no way to
  say "my own record".
- **`check-body-validation`** exists because `POST /prescriptions` with no
  `patientId` did not fail: Prisma drops an undefined where-condition, so it
  matched an arbitrary patient and wrote a prescription onto their record.

The pattern worth keeping: a check that compares against *previous behaviour*
only catches narrowing. Catching widening needs a check that drives the real
thing and asserts who is refused.

## What is not covered

- **No unit tests.** Pricing, discounts, payment allocation, stock movements,
  appointment conflict detection and report state transitions are unverified.
- **No integration tests** for invoice/payment/refund transactions, stock
  receipt and reversal, or notification retry.
- **Only one e2e path.** No patient, pharmacy, inventory or financial journey.
- **No security test suite.** Cross-tenant denial is asserted for the role
  administration API only; the other 390 endpoints are untested for it.
- **No CI gate.** Nothing runs these on push. `[skip ci]` is used deliberately
  because GitHub Actions minutes are limited, so the checks are manual.
- **The 23 remaining `request.body` casts** are classified safe by inspection,
  not by test.
- **Teleconsult video** has never been verified on a real device.
- **No load, accessibility, or backup-restore testing.**

## If you add a framework

The check scripts are the shape the tests want to be: real database, real
Fastify, assert behaviour not implementation. Porting them to vitest would
mostly mean replacing `check()` with `expect()` and the manual loop with a
runner. Do that before adding the next domain, not after — the authorization
migration has 187 `requireRole` call sites left, and each one is a chance to
make the same two classes of mistake.
