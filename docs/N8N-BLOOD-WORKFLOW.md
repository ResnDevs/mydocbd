# n8n Blood Support Workflows

Connect Connected Care blood events to n8n for multi-channel alerts (SMS, Slack, WhatsApp, escalation rules).

**Prerequisites:** API running, blood module live, operator access to Backend Console → `/backend/webhooks`.

---

## 1. Events

| Event | Trigger | Payload `data` fields |
|-------|---------|------------------------|
| `blood.request.created` | POST `/api/v1/blood/requests` succeeds | `id`, `patientName`, `contactPerson`, `mobile`, `bloodGroup`, `bagsNeeded`, `hospitalName`, `hospitalAddress`, `reason`, `urgency`, `notes`, `status`, `createdAt` |
| `blood.contact.created` | POST `/api/v1/blood/contact` succeeds | `id`, `name`, `mobile`, `email`, `subject`, `message`, `createdAt` |

Webhook body shape:

```json
{
  "event": "blood.request.created",
  "orgId": "org-uuid",
  "at": "2026-06-13T12:00:00.000Z",
  "data": { "id": "...", "bloodGroup": "O+", "urgency": "critical", "mobile": "01XXXXXXXXX" }
}
```

Headers:

- `Content-Type: application/json`
- `X-CC-Event: blood.request.created`
- `X-CC-Signature: <hmac-sha256-hex>` (when secret configured)

---

## 2. Register webhook in Connected Care

1. Open **Backend Console** → **Integrations** → **Webhooks** (`/backend/webhooks`).
2. Add endpoint URL from n8n (see below).
3. Enable events: `blood.request.created`, `blood.contact.created`.
4. Set a signing **secret** (recommended).
5. Save.

Webhooks are stored per platform org in organization settings.

---

## 3. n8n setup (operator)

### Option A — n8n.cloud (fastest)

1. Create account at [n8n.io](https://n8n.io).
2. New workflow → **Webhook** trigger node.
3. Method: **POST**, path: e.g. `blood-desk`.
4. Copy **Production URL** (e.g. `https://your.app.n8n.cloud/webhook/blood-desk`).
5. Paste into Connected Care webhooks UI.

### Option B — Self-hosted Docker

From repo root (dev stack):

```bash
cd backend
# Uncomment n8n service in docker-compose.yml, then:
docker compose --profile n8n up -d
# Open http://localhost:5678 — complete n8n first-run setup
```

Production: run n8n on a private URL (`https://n8n.yourdomain.com`). Restrict network access; payload contains patient mobile numbers.

### n8n credentials (n8n side only)

- Twilio or local SMS provider
- Slack incoming webhook
- SendGrid (optional duplicate of SMTP)

Connected Care env is unchanged; use per-org webhooks in Backend Console.

---

## 4. Example workflow — Blood Knock Us

```
[Webhook Trigger]
    → [Function: Verify HMAC] (optional but recommended)
    → [Switch: urgency]
         critical → SMS + Email + Slack
         high     → Email + Slack
         normal   → Email only
    → [Respond to Webhook 200]
```

### HMAC verification (n8n Function node)

Use the same secret as Backend Console webhooks:

```javascript
const crypto = require('crypto');

const secret = $env.WEBHOOK_SECRET; // set in n8n credentials/env
const signature = $request.headers['x-cc-signature'];
const body = JSON.stringify($json);

if (!secret || !signature) {
  throw new Error('Missing secret or X-CC-Signature');
}

const expected = crypto.createHmac('sha256', secret).update(body).digest('hex');
if (signature !== expected) {
  throw new Error('Invalid webhook signature');
}

return $json;
```

**Note:** n8n may parse JSON before verification. If signatures fail, use a **Raw Body** webhook or verify against the raw payload string n8n received.

Alternative: place verification in a **Code** node immediately after Webhook, reading `$input.first().json` and matching Connected Care’s signing:

```javascript
// Connected Care signs: HMAC-SHA256(secret, JSON.stringify({ event, orgId, at, data }))
const crypto = require('crypto');
const items = $input.all();
const headers = items[0].json.headers ?? {};
const payload = items[0].json.body ?? items[0].json;
const secret = 'your-shared-secret';
const body = typeof payload === 'string' ? payload : JSON.stringify(payload);
const sig = headers['x-cc-signature'] || headers['X-CC-Signature'];
const expected = crypto.createHmac('sha256', secret).update(body).digest('hex');
if (sig !== expected) throw new Error('Invalid signature');
return items;
```

### Branch on urgency

Switch node expression: `{{ $json.data.urgency }}`

- Output `critical` → Twilio SMS to on-call list + Send Email + Slack
- Output `high` → Email + Slack
- Default → Email to blood desk distribution list

---

## 5. Testing

1. Configure SMTP in Backend Console (for baseline email path).
2. Register n8n webhook URL + secret.
3. Submit test request at `/blood/knock-us` (use `urgency: critical` in form).
4. Confirm:
   - n8n execution succeeds
   - `/backend/blood/emails` shows admin notification
   - `/backend/blood/requests` shows new row

---

## 6. Security

- Treat n8n webhook URLs as **secrets** — they accept patient contact data.
- Always enable **HMAC verification** in production.
- Do not expose n8n UI publicly without authentication.
- Blood payloads include `mobile` — comply with local health data policies.

---

## References

- [BLOOD-LAUNCH-AND-N8N-PLAN.md](./BLOOD-LAUNCH-AND-N8N-PLAN.md)
- Backend webhooks UI: `/backend/webhooks`
- API routes: `backend/apps/api/src/routes/blood-support.ts`
