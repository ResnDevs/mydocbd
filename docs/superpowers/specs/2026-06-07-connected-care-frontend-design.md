# Connected Care Frontend Design Spec

**Date:** 2026-06-07  
**Status:** Approved — design locked, implementation in progress

## Summary

Pixel-faithful React + TypeScript frontend for Connected Care, covering all portals with mock data. Visual source of truth is `design-reference/` (immutable).

## Design Lock

- Extracted from `Doctor management.zip` → `design-reference/`
- `design-reference/README-LOCK.md` — do not edit reference files
- Tokens ported verbatim from `design-reference/assets/tokens.css`

## Architecture

- **Monorepo:** `apps/web`, `apps/patient-pwa`, `packages/ui`, `packages/mock-data`, `packages/types`
- **Stack:** React 18, TypeScript, Vite, React Router v6, TanStack Query, lucide-react, react-i18next (patient)
- **Approach:** Single SPA for web portals + separate patient PWA

## Portals & Routes

| Portal | Prefix | Screens |
|--------|--------|---------|
| Public | `/`, `/login`, `/onboarding` | 5 |
| Doctor | `/app/*` | 16 |
| Assistant | `/desk/*` | 8 |
| Admin | `/admin/*` | 8 |
| Patient | `apps/patient-pwa` | 2 layouts |

## Out of Scope (This Phase)

Real API, OTP auth backend, WebSocket queue, SMS, Claude AI, PDF generation, S3 uploads.

## Fidelity Rules

1. Match prototype colors, spacing, radii from `tokens.css`
2. Status = color + icon + label
3. Bilingual EN/বাং for patient-facing copy
4. Fix React to match prototype — never edit `design-reference/`
