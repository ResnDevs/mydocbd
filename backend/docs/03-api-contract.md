# 03 — API Contract

Base URL: `/api/v1`  
Auth: `Authorization: Bearer <access_token>`  
Tenant: `orgId` in JWT (no `X-Org-Id` after login)

## Auth

| Method | Path | Body | Response |
|--------|------|------|----------|
| POST | `/auth/otp/send` | `{ phone }` | `{ ok: true, expiresIn: 300 }` |
| POST | `/auth/otp/verify` | `{ phone, code, role? }` | `{ accessToken, user }` |
| POST | `/auth/login` | `{ phone, password, role? }` | `{ accessToken, user }` |
| POST | `/auth/logout` | — | `{ ok: true }` |
| GET | `/auth/me` | — | `{ user, context? }` |

`user`: `{ id, orgId, role, name, phone }`  
`context` (assistant): `{ doctorId, chamberId, permissions[] }`

## CMS (public read)

| Method | Path | Query | Response |
|--------|------|-------|----------|
| GET | `/content` | `locale`, `namespace?`, `keys?` | `{ entries: Record<string,string> }` |
| GET | `/theme` | `orgSlug?` | `ThemeTokens JSON` |

## Admin — CMS write

| Method | Path | Body |
|--------|------|------|
| GET | `/admin/content` | query: `locale`, `namespace` |
| PUT | `/admin/content/:key` | `{ locale, value, type? }` |
| GET | `/admin/settings` | — |
| PUT | `/admin/settings` | `{ settings: object }` |
| GET | `/admin/theme` | — |
| PUT | `/admin/theme` | `{ tokens: object }` |
| GET | `/admin/feature-flags` | — |
| PUT | `/admin/feature-flags` | `{ flags: object }` |

## Patients

| Method | Path | Notes |
|--------|------|-------|
| GET | `/patients` | List (doctor, assistant with register perm) |
| GET | `/patients/:id` | Single patient |
| GET | `/patients/search` | `?q=` phone, name, id |
| POST | `/patients` | Create (assistant register) |
| GET | `/patients/:id/history` | `HistoryEvent[]` |

## Queue

| Method | Path | Body | Replaces mock |
|--------|------|------|---------------|
| GET | `/queue` | `?chamberId=` | `fetchQueue` |
| GET | `/queue/state` | `?chamberId=` | `fetchQueueState` |
| GET | `/queue/stats` | `?chamberId=` | `fetchQueueStats` |
| POST | `/queue/check-in` | `{ arrivedIndex, vitals? }` | `checkInPatient` |
| POST | `/queue/call-next` | `{ chamberId }` | `callNext` |
| POST | `/queue/complete` | `{ chamberId }` | `completeCurrent` |
| POST | `/queue/skip` | `{ chamberId }` | `skipCurrent` |
| POST | `/queue/pause` | `{ chamberId, paused }` | `pauseQueue` |
| POST | `/queue/reorder` | `{ chamberId, index, direction }` | `reorderQueue` |
| DELETE | `/queue/:entryId` | — | `removeQueueEntry` |

## WebSocket

`WS /api/v1/ws/queue?chamberId=&token=`  
Messages: `{ type: 'queue.updated', payload: QueueState }`

## Appointments

| Method | Path |
|--------|------|
| GET | `/appointments` |
| GET | `/appointments/requests` |
| POST | `/appointments/requests/:id/approve` |
| POST | `/appointments/requests/:id/decline` |
| POST | `/appointments/requests` (patient) |

## Prescriptions

| Method | Path |
|--------|------|
| GET | `/prescriptions` |
| GET | `/prescriptions/:id` |
| POST | `/prescriptions` |
| PUT | `/prescriptions/:id` |
| POST | `/prescriptions/:id/issue` |

## Drugs

| Method | Path |
|--------|------|
| GET | `/drugs` | `?q=` |
| GET | `/drugs/prices` |
| POST | `/drugs/:id/favorite` |

## Notifications

| Method | Path |
|--------|------|
| GET | `/notifications` |
| GET | `/notifications/unread-count` |
| PATCH | `/notifications/:id/read` |
| POST | `/notifications/read-all` |

## Dashboards

| Method | Path |
|--------|------|
| GET | `/dashboard/doctor` |
| GET | `/dashboard/assistant` |
| GET | `/dashboard/admin` |

## RBAC

| Method | Path |
|--------|------|
| GET | `/chambers` |
| POST | `/chambers` |
| PUT | `/chambers/:id` |
| GET | `/assistants` |
| POST | `/assistants/invites` |
| PATCH | `/assistants/:id` |
| POST | `/assistants/:id/revoke` |
| GET | `/assistants/context` |
| PUT | `/assistants/context` |
| GET | `/permissions/defs` |
| GET | `/audit` | `?limit=30` |

## Patient app (`/me`)

| Method | Path |
|--------|------|
| GET | `/me` |
| GET | `/me/medicines` |
| POST | `/me/medicines/:doseId/taken` |
| GET | `/me/history` |
| GET | `/me/alerts` |
| GET | `/me/appointments` |
| POST | `/me/appointments/request` |

## Uploads & AI

| Method | Path |
|--------|------|
| POST | `/reports/upload` | multipart |
| POST | `/ai/chat` | `{ message, sessionId? }` |

## Admin staff

| Method | Path |
|--------|------|
| GET | `/admin/staff` |
| POST | `/admin/staff/invite` |

## Error format

```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "Assistant lacks permission: queue"
  }
}
```

HTTP codes: 400 validation, 401 unauthenticated, 403 forbidden/tenant, 404 not found, 409 conflict.
