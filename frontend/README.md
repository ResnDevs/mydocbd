# Connected Care — Frontend

All client-side code for Connected Care lives in this directory.

## Structure

```
frontend/
├── apps/
│   ├── web/           # Main Vite + React app (all portals)
│   └── patient-pwa/   # Patient mobile/desktop UI (imported by web)
└── packages/
    ├── types/         # Shared TypeScript types
    ├── ui/            # Design tokens, PortalLayout, theme CSS
    └── mock-data/     # Mock API + local state
```

## Commands

From repo root:

```bash
npm run dev
npm run build
```

From this directory:

```bash
npm install
npm run dev
```

## Development

- **Web app:** `apps/web` → http://localhost:5173
- **Optional standalone patient PWA:** `npm run dev -w @connected-care/patient-pwa` → port 5174

Patient routes (`/patient`, `/patient/desktop`) are served by the web app; the patient-pwa package is linked via Vite alias (`@/` → `patient-pwa/src`).
