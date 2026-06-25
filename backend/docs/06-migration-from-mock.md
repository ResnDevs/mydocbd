# 06 — Migration from Mock Data

## Strategy

Replace `@connected-care/mock-data` incrementally. Keep mock behind `VITE_USE_MOCK=true` for offline dev.

## Phase 1 — Auth + CMS

| Frontend file | Change |
|---------------|--------|
| `LoginPage.tsx` | Call `POST /auth/otp/verify` instead of setTimeout navigate |
| `main.tsx` | Fetch `/api/v1/theme`, inject CSS variables |
| `patient-pwa/i18n` | Backend plugin for `patient.*` keys |
| `PortalLayout` | Fetch `nav.{role}.*` labels |

## Phase 2 — Queue + patients

| Mock function | API |
|---------------|-----|
| `fetchQueue`, `fetchQueueState` | `GET /queue`, `/queue/state` |
| `checkInPatient`, `callNext`, etc. | POST queue endpoints |
| `fetchPatients`, `searchPatients` | `GET /patients`, `/search` |
| React Query polling | WebSocket `queue.updated` |

Files: `QueuePage.tsx` (doctor + assistant), `queueStore` usage.

## Phase 3 — Appointments + RBAC

| Mock function | API |
|---------------|-----|
| `fetchAppointments`, `fetchPendingAppointmentRequests` | appointments routes |
| `approveAppointmentRequest`, `declineAppointmentRequest` | POST approve/decline |
| `relationshipStore` | `/assistants/*`, `/chambers` |
| `AssistantSessionContext` | `GET/PUT /assistants/context` |

## Phase 4 — Patient app

| Source | API |
|--------|-----|
| `patientData.ts` medicines | `GET /me/medicines` |
| `patientData.ts` history | `GET /me/history` |
| `MedicineContext` taken state | `POST /me/medicines/:id/taken` |
| `patientData.ts` doctors/booking | `POST /me/appointments/request` |
| `ChatPage` mock replies | `POST /ai/chat` |

## Phase 5 — Clinical + admin

| Mock function | API |
|---------------|-----|
| `fetchPatientHistory` | `GET /patients/:id/history` |
| `fetchDrugs` | `GET /drugs` |
| Prescription pages | `/prescriptions` |
| `fetchAdminDashboard`, `fetchStaffMembers` | `/dashboard/admin`, `/admin/staff` |
| `fetchAuditLog` | `GET /audit` |

## New package: `frontend/packages/api-client`

```typescript
export const api = createClient({
  baseUrl: import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api/v1',
  getToken: () => localStorage.getItem('cc_token'),
});
```

Typed methods mirror mock API surface for drop-in replacement.

## Environment

```env
# frontend/apps/web/.env
VITE_API_URL=http://localhost:3000/api/v1
VITE_USE_MOCK=false
```

## Data migration

Seed script `backend/packages/db/prisma/seed.ts` imports:
- `patients.ts`, `drugs.ts`, `history.ts`, `relationships.ts`, `admin.ts`
- `en.json`, `bn.json` flattened to ContentEntry rows

Demo org `popular-diagnostics` matches current prototype UX.

## Testing cutover

1. Run `docker compose up` (Postgres, Redis, MinIO)
2. `npm run db:migrate && npm run db:seed`
3. `npm run dev -w @connected-care/api`
4. Frontend `VITE_USE_MOCK=false`
5. Verify login → doctor queue → assistant check-in → patient medicines
