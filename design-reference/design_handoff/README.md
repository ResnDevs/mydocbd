# Connected Care — Developer Handoff

A production-build specification for **Connected Care**, a connected healthcare platform for clinics in Bangladesh. This package lets a developer (or Claude Code) rebuild the prototype as a real, deployable application.

## What this package is
The `prototype/` folder contains the **design reference** — working HTML/CSS/JS prototypes that show the intended look, flows, and interactions. **They are not production code to ship directly.** Your job is to recreate these designs in a real stack (see `ARCHITECTURE.md` → "Recommended stack") wiring them to a real backend, auth, database, and SMS provider.

Fidelity: **High-fidelity.** Colors, type, spacing, components and interactions are final. Reproduce them faithfully using `DESIGN_TOKENS.md` and the live `prototype/assets/tokens.css`.

## Read these in order
1. **`ARCHITECTURE.md`** — system overview, recommended stack, the full page/route map (35 screens, 4 portals + public), shared shell, role-based access.
2. **`DATA_MODEL.md`** — entities, relationships, and a ready-to-run Postgres schema.
3. **`API_SPEC.md`** — REST endpoints per feature, request/response shapes, auth requirements.
4. **`BACKEND.md`** — real wiring: OTP auth + JWT, database, SMS (provider options for BD), file uploads, the two AI assistants, realtime queue, PDF prescriptions.
5. **`DESIGN_TOKENS.md`** — exact colors, type, spacing, radii, shadows, component specs.
6. **`BUILD_PLAN.md`** — phased, milestone-based implementation plan for Claude Code.

## The product in one paragraph
Four roles share one patient record. **Assistants** (reception) register patients without duplicates, run a live queue, and upload reports. **Doctors** see a unified medical history, prescribe (BMDC-style, printable), and consult in-person or by video. **Patients** carry a bilingual (English/বাংলা) mobile app with medicines, reminders, history, and a record-grounded AI assistant. **Admins** manage doctors, staff, chambers, billing, and clinic-wide analytics. Two AI surfaces (patient + doctor) run on Claude, grounded strictly in the patient record.

## Prototype tech (what you're translating FROM)
- Static HTML per screen; shared `assets/tokens.css` (design system) and per-portal JS shells (`shell.js`, `assistant-shell.js`, `admin-shell.js`) that inject the sidebar/topbar.
- Vanilla JS for interactions; no framework, no build step.
- Sample data is inline in each page (Bangladeshi names, Dhaka/Chittagong chambers, real BD medicine brands).
- AI calls use a host `window.claude.complete` shim — replace with a real server-side Claude call (see `BACKEND.md`).

## Conventions that matter
- **Status is always color + icon + label**, never color alone (accessibility).
- **Bilingual**: every patient-facing string ships English + Bangla (`Hind Siliguri`). Keep an i18n table; do not hardcode.
- **Money** in Bangladeshi Taka (৳), **phones** as `+8801XXXXXXXXX`, tabular figures for vitals/tokens/money.
- **Auth is OTP-first** (phone + 6-digit code); password is secondary.

See `prototype/index.html` for the launcher that links every screen.
