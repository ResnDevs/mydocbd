# Connected Care — Design System

The visual system behind **Connected Care**, a connected healthcare platform for clinics in Bangladesh (Dhaka / Chittagong). It links four roles around one patient record: **Doctor**, **Assistant** (reception), **Patient** (mobile, bilingual), and **Admin**.

This design system is authored in-house (not derived from an external brand). The single source of truth is **`assets/tokens.css`** — every screen in the platform consumes it.

## Index
- `assets/tokens.css` — the live token + component stylesheet (source of truth)
- `colors_and_type.css` — documented token reference (colors + type, base + semantic)
- `preview/` — Design System tab cards (colors, type, spacing, components, brand)
- `SKILL.md` — Agent Skill manifest
- Live product screens at project root (`index.html` is the launcher)

## Brand in one line
Calm, clinical, trustworthy. Deep navy authority + soft mint/blue care tones, on generous white space. Never loud — medical software people use all day.

## CONTENT FUNDAMENTALS
- **Voice:** plain, reassuring, second-person ("Write prescription", "You're all set"). Imperative for actions.
- **Bilingual:** patient-facing surfaces ship English + Bangla (`Hind Siliguri`). Bangla is first-class, not an afterthought.
- **Casing:** Title Case for screen titles, Sentence case for body and helper text. Buttons are Sentence case ("Send to prescription").
- **Numbers / data:** tabular figures for vitals, tokens, money (৳). Status is always **color + icon + label**, never color alone (accessibility).
- **No emoji** in clinical chrome; a single 🇧🇩 / 📹 appears only as a functional glyph (flag, video). Tone is professional, warm, never jokey.

## VISUAL FOUNDATIONS
- **Color:** one navy primary (`#252B60`) + near-black sidebar (`#13122A`). Care accents: mint, sky blue, soft pink, yellow. Every status has a *tint* fill (e.g. `--tint-success`) for soft badges.
- **Type:** Inter for UI, Hind Siliguri for Bangla. Tight headings (letter-spacing -0.01 to -0.02em), 1.5 body line-height.
- **Spacing & shape:** 8/12/16/20px rhythm. Radii: 8 buttons, 12 cards, 16 modals, 999 pills. Cards = 1px border + very soft shadow, never heavy.
- **Elevation:** layered, subtle — `--shadow-card` for rest, `--shadow-card-hover` on hover, `--shadow-modal`/`--shadow-dropdown` for overlays. No hard drop shadows.
- **Backgrounds:** flat. App canvas `#F5F7FA`, surfaces white. No gradients except the brand logo chip and dark hero panels (radial glow).
- **Motion:** quick and restrained — 0.12–0.18s ease on hover/press; `translateY` entrance fades; toast slides up. Buttons depress `translateY(1px)` on `:active`.
- **Hover/press:** ghost buttons darken bg + border; primary darkens; cards lift via shadow. Focus rings are a 3px tinted halo (`--tint-blue` / `--tint-primary`).
- **Layout:** fixed 248px sidebar (collapses to 76px ≤1080px), sticky 68px topbar, content max-width ~1320px centered.

## ICONOGRAPHY
Inline SVG, **Lucide-style**: 24×24 viewBox, `fill:none`, `stroke:currentColor`, ~1.9–2 stroke-width, round caps/joins. Icons inherit text color and are sized 13–24px by context. No icon font, no PNG icons, no emoji as iconography. To reuse: copy the `<path>` data from `assets/shell.js` (ICON map) or any screen.
