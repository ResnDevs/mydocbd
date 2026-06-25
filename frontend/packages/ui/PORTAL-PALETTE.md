# Portal Colour Palette

Each portal has a distinct accent so the sidebar, active nav item, primary buttons and links are instantly recognisable. The **Backend / Platform console** is intentionally the most different (violet) to separate platform operations from clinic-facing portals.

Implemented as CSS-variable overrides on a `portal-{role}` class applied to the app shell
(`frontend/packages/ui/src/layouts/PortalLayout.tsx` → `<div className="app portal-{role}">`).
Definitions live in `frontend/packages/ui/src/theme/tokens.css`.

| Portal | Route | Accent name | `--color-primary` | `--color-primary-dark` (sidebar) | `--tint-primary` (soft fill) |
|--------|-------|-------------|-------------------|----------------------------------|------------------------------|
| Doctor | `/app` | Medical blue | `#2563A8` | `#14213D` | `#E7F0FD` |
| Assistant | `/desk` | Clinical teal-green | `#1F7A63` | `#0E2A23` | `#E1F2EC` |
| Clinic Admin | `/admin` | Gold / bronze | `#97701A` | `#2A2310` | `#FAF2D9` |
| **Backend / Platform** | `/backend` | **Platform violet** | `#5B3FB5` | `#1C1340` | `#ECE6FA` |
| Patient | `/patient` | Patient rose | `#B23A66` | `#2C1320` | `#FAE9F0` |

## What each variable drives
- `--color-primary` — active sidebar link, primary buttons, links, header accents, focus states.
- `--color-primary-dark` — sidebar background.
- `--tint-primary` — soft status/selection fills.

All accents are chosen to meet ~AA contrast with white text on buttons and with the dark sidebar.

## Shared tokens (unchanged, all portals)
- Status: success `#22C55E`, danger `#EF4444`, orange `#FF7A3D`
- Neutrals: heading `#20275A`, text `#4F5177`, muted `#6B7395`, border `#DCE3EA`, bg-soft `#F5F7FA`
- Brand logo gradients remain per-portal in `nav-config.ts` (`portalConfigs[role].logoGradient`).

## How to change a portal's colour
Edit the matching `.portal-{role}` block in `tokens.css` and update this table. No component changes needed — every accent reads from these three variables.
