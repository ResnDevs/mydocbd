# Connected Care — Claude Code Instructions

You are implementing **Connected Care**, a connected healthcare platform for clinics in Bangladesh, from a design + spec handoff.

## Start here
Read in order: `README.md` → `ARCHITECTURE.md` → `DATA_MODEL.md` → `API_SPEC.md` → `BACKEND.md` → `DESIGN_TOKENS.md` → `BUILD_PLAN.md`. Then follow `BUILD_PLAN.md` phase by phase.

## The `prototype/` folder is design reference, not shippable code
Open `prototype/index.html` to navigate all 35 screens. The HTML/CSS/JS shows the exact intended UI and interactions. Recreate it in the real stack (see ARCHITECTURE) wired to a real backend — do **not** ship the static HTML.

## Non-negotiables
- OTP-first auth; secrets server-side only; per-clinic data isolation; audit-log every clinical/admin mutation.
- Bilingual EN/বাংলা for all patient-facing copy (i18n table, never hardcode, never bake text into images).
- Status is always color + icon + label.
- AI is server-side Claude, grounded strictly in the patient record, with the guardrail prompts in BACKEND.md §4 — never free medical advice.
- Reproduce visuals from DESIGN_TOKENS.md / prototype/assets/tokens.css faithfully (high-fidelity).

## Definition of done
The end-to-end loop in `BUILD_PLAN.md` → "Acceptance" works for real: register → queue → prescribe (PDF) → patient app + reminder → admin rollup.
