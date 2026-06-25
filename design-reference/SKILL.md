---
name: connected-care-design
description: Use this skill to generate well-branded interfaces and assets for Connected Care, a connected healthcare platform for clinics in Bangladesh (Doctor, Assistant, Patient, Admin portals). Contains design guidelines, colors, type, fonts, and component patterns for prototyping or production.
user-invocable: true
---

Read the README.md file in this skill, then explore the other files:
- `assets/tokens.css` — the live token + component stylesheet (source of truth). Link it directly; never re-derive tokens.
- `colors_and_type.css` — documented color + type reference.
- `preview/` — visual specimen cards for every token group.
- Product screens at project root (start at `index.html`).

When building: copy `assets/tokens.css` into your output and use its CSS variables (`--color-primary`, `--tint-success`, `--radius-card`, `--shadow-card`, etc.) and component classes (`.btn`, `.badge`, `.card`, `.chip`, `.input`, sidebar/topbar). Status is always **color + icon + label**. Patient-facing surfaces are bilingual (English + `Hind Siliguri` Bangla). Icons are inline Lucide-style SVG (24×24, stroke 1.9–2, no fill) — copy paths from `assets/shell.js`.

If invoked without guidance, ask what to build, ask a few questions, and act as an expert designer outputting HTML artifacts or production code in this brand.
