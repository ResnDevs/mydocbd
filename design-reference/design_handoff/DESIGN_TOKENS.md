# Design Tokens & Component Specs

Source of truth: `prototype/assets/tokens.css`. Map these into your theme (Tailwind config, CSS vars, or RN theme). Documented reference also in `prototype/colors_and_type.css`.

## Color
| Token | Hex | Use |
|-------|-----|-----|
| primary | `#252B60` | primary buttons, active nav |
| primary-dark | `#13122A` | sidebar, dark hero/CTA |
| primary hover | `#1D2350` | primary :hover |
| heading | `#20275A` | headings |
| text | `#4F5177` | body |
| muted | `#7E85A2` | secondary/caption |
| border | `#DCE3EA` | hairlines |
| surface | `#EEF1F5` | control tracks |
| bg-soft | `#F5F7FA` | app canvas |
| bg | `#FFFFFF` | surfaces |
| mint | `#A6CCC1` · blue `#8CB9F3` · pink `#E6C3CC` · yellow `#EDD768` · cta `#F3C4D5` · orange `#FF7A3D` | care accents |
| success `#22C55E` · danger `#EF4444` | semantic |

**Status tints** (soft badge fills): success `#E6F7ED`/text `#15803D`, orange `#FFEDE3`/`#C2410C`, yellow `#FBF6DC`/`#8A7515`, blue `#E7F0FD`/`#2563A8`, mint `#E8F2EE`/`#3F7A68`, pink `#FAEEF1`/`#8a3556`, primary `#ECEEF6`/`#252B60`. Badge = tint bg + colored dot + label.

## Type
- UI font **Inter** (400/500/600/700); Bangla **Hind Siliguri** (same weights). Load both.
- Sizes (px): KPI 30 · h1 26 · page-title 24 · card-h 15 · body 14 · small 12.5 · micro 11.5.
- Headings: weight 600–700, letter-spacing −0.01 to −0.02em. Body line-height 1.5. Tabular figures for numbers.

## Radii
input 8 · button 8 · card 12 · modal 16 · pill 999.

## Elevation
- card `0 1px 4px rgba(37,43,96,.08)`
- card-hover `0 6px 20px rgba(37,43,96,.12)`
- dropdown `0 4px 16px rgba(37,43,96,.12)`
- modal `0 8px 32px rgba(37,43,96,.16)`

## Spacing & layout
8/12/16/20px rhythm. Sidebar 248px (collapse to 76px ≤1080px). Topbar 68px sticky. Content max-width ~1320px centered. Cards = 1px border + soft shadow, never heavy.

## Motion
0.12–0.18s ease on hover/press. Entrance: translateY fade. Buttons depress `translateY(1px)` on :active. Focus = 3px tinted ring.

## Components (recreate these)
- **Button**: variants primary / ghost / soft / cta; sizes sm/default/lg. Primary = navy bg, white text. Maintain ≥4.5:1 contrast (on dark sections use white bg + navy text).
- **Badge**: pill, tint bg + 7px dot + label.
- **Chip**: filter pill w/ count; active = navy.
- **Input / select / search**: 1px border, focus ring `0 0 0 3px tint-blue`.
- **Card**: white, 1px border, radius 12, shadow-card; hover lifts.
- **KPI tile**: icon chip + big value + label + trend.
- **Sidebar nav**: dark rail, active item navy with mint left-accent; sections; badges.
- **Topbar**: breadcrumb + global search (`/` focus) + notifications dropdown + primary action.
- **Modal**: centered, radius 16, shadow-modal, backdrop blur, Esc/click-out close.
- **Toast**: bottom-center, dark, slides up, auto-dismiss ~2.2s.
- **Status timeline**, **queue row**, **prescription sheet (A4)**, **phone shell + bottom tab bar** — see respective prototype files.

## Iconography
Inline SVG, **Lucide-style**: 24×24 viewBox, `fill:none`, `stroke:currentColor`, stroke-width ~1.9–2, round caps/joins. In React use `lucide-react` (matching set). No icon fonts, no emoji as icons (the 🇧🇩/📹 glyphs are functional, keep or replace with SVG).

## Accessibility
Status never by color alone (always icon+label). Hit targets ≥44px on mobile. Maintain AA contrast. Bilingual: never bake text into images; keep an i18n table.
