# 05 — CMS and i18n

## Principles

1. **No user-facing string is hardcoded in production** — frontend reads CMS at runtime
2. **Structured settings** (numbers, booleans, enums) live in `OrganizationSettings`, not CMS text
3. **Locales**: `en` (default), `bn` (patient portal full; staff portals EN-first)
4. **Resolution order**: tenant content override → organization default → platform seed

## Content key format

Dot-separated namespaces mirroring frontend structure:

```
{namespace}.{section}.{key}
```

Examples:
- `public.landing.hero.title`
- `nav.doctor.queue.label`
- `patient.medicines.title`
- `doctor.faq.item.1.question`

## Content types

| Type | Use |
|------|------|
| `text` | Plain string, single line |
| `html` | Rich text (marketing, FAQ answers) |
| `json` | Structured (nav items array, feature list) |

## Theme tokens

Stored as JSON, keys map to CSS variables:

```json
{
  "colorPrimary": "#252B60",
  "colorPrimaryDark": "#13122A",
  "colorBlue": "#8CB9F3",
  "colorMint": "#A6CCC1",
  "colorPink": "#E6C3CC",
  "colorYellow": "#EDD768",
  "fontFamily": "Inter",
  "fontFamilyBn": "Hind Siliguri"
}
```

API `GET /theme` returns merged tokens. Frontend injects:

```javascript
document.documentElement.style.setProperty('--color-primary', tokens.colorPrimary);
```

## Notification templates

Event types: `report.uploaded`, `appt.pending`, `appt.confirmed`, `rx.issued`, `followup.due`

Template body supports variables: `{{patientName}}`, `{{doctorName}}`, `{{chamberName}}`, `{{slotAt}}`

## Settings keys (OrganizationSettings JSON)

```json
{
  "org": {
    "name": "Popular Diagnostics Group",
    "supportPhone": "01711 000 000",
    "timezone": "Asia/Dhaka"
  },
  "queue": {
    "tokenPrefix": "A-",
    "defaultConsultMinutes": 15
  },
  "compliance": {
    "requireStaffOtp": true,
    "auditClinicalAccess": true,
    "bmdcRxFormat": true
  },
  "features": {
    "teleconsult": true,
    "aiChat": true,
    "patientPwa": true
  }
}
```

## Frontend integration

### Patient i18n

```typescript
// i18next backend plugin
i18n.use(Backend).init({
  backend: {
    loadPath: '/api/v1/content?locale={{lng}}&namespace=patient',
    parse: (data) => JSON.parse(data).entries,
  },
});
```

### Portal nav

`PortalLayout` fetches `nav.{role}.*` on mount, merges with icons from static map.

### Public pages

`LandingPage`, `LoginPage`, `WebsitePage` use `useContent('public.landing')` hook.

## Admin CMS UI (implementation phase)

Built into admin console or separate `/admin/cms` routes:

- Tree browser by namespace
- EN / BN side-by-side editor
- Preview link to frontend with `?cmsPreview=1`
- Publish / rollback via ContentVersion
- Theme color pickers bound to token keys

## Seed strategy

1. Export `en.json` + `bn.json` → flat keys `patient.{path}`
2. Export `nav-config.ts` labels → `nav.{role}.{id}.label`
3. Export `FaqPage` Q&A → `doctor.faq.item.{n}.*`
4. Export `portals.ts` + landing copy → `public.landing.*`
5. Platform seed on migrate; org clone on tenant create

Full key list: [`07-content-key-registry.md`](07-content-key-registry.md)
