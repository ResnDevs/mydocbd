#!/usr/bin/env node
/**
 * End-to-end API smoke test — run after seed with API on :3000
 * Usage: npm run smoke
 *        API_BASE=http://localhost:3000 npm run smoke
 *        SMOKE_TOKEN=<jwt> npm run smoke   # skip login (avoids rate limit)
 */

const BASE = (process.env.API_BASE ?? 'http://127.0.0.1:3000').replace(/\/$/, '');
const API = `${BASE}/api/v1`;

const DEMO = {
  phone: process.env.SMOKE_PHONE ?? '01711042309',
  // One-phone-one-portal isolation: the demo patient has a distinct phone from the doctor.
  patientPhone: process.env.SMOKE_PATIENT_PHONE ?? '01710000005',
  password: process.env.SMOKE_PASSWORD ?? 'demo1234',
  orgSlug: process.env.SMOKE_ORG_SLUG ?? 'popular-diagnostics',
  platformOrgSlug: process.env.SMOKE_PLATFORM_ORG_SLUG ?? 'connected-care-platform',
  platformPhone: process.env.SMOKE_PLATFORM_PHONE ?? '01701077793',
  platformPassword: process.env.SMOKE_PLATFORM_PASSWORD ?? '',
  patientId: process.env.SMOKE_PATIENT_ID ?? 'P-1042',
};

const results = [];

function pass(name, detail = '') {
  results.push({ name, ok: true, detail });
  console.log(`  ✓ ${name}${detail ? ` — ${detail}` : ''}`);
}

function fail(name, detail = '') {
  results.push({ name, ok: false, detail });
  console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
}

async function json(method, path, body, token) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { ok: res.ok, status: res.status, data };
}

async function login(role, orgSlug, phone = DEMO.phone, password = DEMO.password) {
  const res = await json('POST', '/auth/login', {
    contact: phone,
    password,
    role,
    orgSlug,
  });
  const token = res.data?.token ?? res.data?.accessToken;
  if (!res.ok || !token) {
    throw new Error(`${role} login failed (${res.status}): ${JSON.stringify(res.data)}`);
  }
  return token;
}

function detail(res) {
  if (res.data && typeof res.data === 'object') return JSON.stringify(res.data).slice(0, 400);
  return String(res.data ?? res.status).slice(0, 400);
}

async function main() {
  console.log(`\nConnected Care smoke test → ${BASE}\n`);

  try {
    const h = await fetch(`${BASE}/health`).then((r) => r.json());
    if (h.ok && h.db === 'up') pass('GET /health', `db=${h.db}, uptime=${h.uptimeSec}s`);
    else fail('GET /health', JSON.stringify(h));
    if (h.security) {
      const sec = h.security;
      pass(
        'GET /health security',
        [
          sec.jwtStrong ? 'jwt' : 'jwt-weak',
          sec.demoOtpDisabled ? 'no-demo-otp' : 'demo-otp-on',
          sec.platformOrgConfigured ? 'platform-org' : 'no-platform-org',
          sec.productionReady ? 'prod-ready' : 'not-prod-ready',
        ].join(', '),
      );
    }
    if (h.integrations) pass('GET /health integrations', Object.keys(h.integrations).join(', '));
  } catch (e) {
    fail('GET /health', e.message);
    console.error('\nStart API: npm run dev:api\n');
    process.exit(1);
  }

  let doctorToken = process.env.SMOKE_TOKEN;
  if (doctorToken) {
    pass('Auth', 'using SMOKE_TOKEN');
  } else {
    try {
      doctorToken = await login('doctor', DEMO.orgSlug);
      pass('POST /auth/login (doctor)');
    } catch (e) {
      fail('POST /auth/login (doctor)', e.message);
      console.error('\nTip: wait 1 min (rate limit) or pass SMOKE_TOKEN from a fresh login\n');
      process.exit(1);
    }
  }

  const patients = await json('GET', '/patients?limit=5', null, doctorToken);
  if (patients.ok && Array.isArray(patients.data?.items)) {
    pass('GET /patients', `${patients.data.items.length} rows`);
  } else {
    fail('GET /patients', `${patients.status}`);
  }

  const history = await json('GET', `/patients/${DEMO.patientId}/history`, null, doctorToken);
  if (history.ok && Array.isArray(history.data)) {
    const hasEventType = history.data.length === 0 || history.data[0]?.eventType;
    pass('GET /patients/:id/history', hasEventType ? `${history.data.length} events · eventType` : `${history.data.length} events`);
  } else fail('GET /patients/:id/history', `${history.status}`);

  const patientConditions = await json('GET', `/patients/${DEMO.patientId}/conditions`, null, doctorToken);
  if (patientConditions.ok && Array.isArray(patientConditions.data?.conditions)) {
    pass('GET /patients/:id/conditions', `${patientConditions.data.conditions.length} chronic`);
  } else {
    fail('GET /patients/:id/conditions', `${patientConditions.status}`);
  }

  const family = await json('GET', `/patients/${DEMO.patientId}/family`, null, doctorToken);
  if (family.ok && Array.isArray(family.data)) pass('GET /patients/:id/family', `${family.data.length} members`);
  else fail('GET /patients/:id/family', `${family.status}`);

  const search = await json('GET', '/search?q=shah', null, doctorToken);
  if (search.ok && search.data?.patients) {
    const extras = [
      search.data.drugs?.length ? `${search.data.drugs.length} drugs` : null,
      search.data.messages?.length ? `${search.data.messages.length} msgs` : null,
    ].filter(Boolean).join(', ');
    pass('GET /search', `${search.data.patients.length} patients${extras ? ` · ${extras}` : ''}`);
  } else {
    fail('GET /search', `${search.status}`);
  }

  const inbox = await json('GET', '/messages/inbox', null, doctorToken);
  if (inbox.ok && Array.isArray(inbox.data)) pass('GET /messages/inbox', `${inbox.data.length} threads`);
  else fail('GET /messages/inbox', `${inbox.status}`);

  const twoFa = await json('GET', '/auth/2fa/status', null, doctorToken);
  if (twoFa.ok && typeof twoFa.data?.enabled === 'boolean') pass('GET /auth/2fa/status', twoFa.data.enabled ? 'enabled' : 'off');
  else fail('GET /auth/2fa/status', `${twoFa.status}`);

  const drugStats = await json('GET', '/drugs/stats', null, doctorToken);
  if (drugStats.ok && drugStats.data?.globalCatalog != null) {
    pass('GET /drugs/stats', `${drugStats.data.globalCatalog} global`);
  } else {
    fail('GET /drugs/stats', `${drugStats.status}`);
  }

  const slots = await json('GET', '/appointment-slots', null, doctorToken);
  if (slots.ok && Array.isArray(slots.data)) pass('GET /appointment-slots', `${slots.data.length} slots`);
  else fail('GET /appointment-slots', `${slots.status}`);

  const appts = await json('GET', '/appointments?limit=5', null, doctorToken);
  const apptId = appts.data?.items?.[0]?.id;
  if (appts.ok && apptId) {
    const tele = await json('GET', `/appointments/${apptId}/teleconsult`, null, doctorToken);
    if (tele.ok && tele.data?.joinUrl) pass('GET /appointments/:id/teleconsult', tele.data.provider ?? 'room');
    else fail('GET /appointments/:id/teleconsult', `${tele.status}`);
  } else if (appts.ok) {
    pass('GET /appointments/:id/teleconsult', 'skipped — no appointments');
  } else {
    fail('GET /appointments', `${appts.status}`);
  }

  const plans = await json('GET', '/billing/plans', null, doctorToken);
  if (plans.ok && Array.isArray(plans.data)) pass('GET /billing/plans', `${plans.data.length} plans`);
  else fail('GET /billing/plans', `${plans.status}`);

  const pushCfg = await fetch(`${API}/push/config`).then((r) => r.json());
  pass('GET /push/config', pushCfg.enabled ? 'enabled' : 'demo');

  const rxDraft = await json('POST', '/prescriptions', {
    patientId: DEMO.patientId,
    dx: 'Smoke HTN',
    advice: ['Low-salt diet'],
    clinicalNote: 'Review in 2 weeks',
    lines: [{ name: 'Napa Extend', generic: 'Paracetamol', dose: '1+0+0', timing: 'After meal', duration: '7 days' }],
  }, doctorToken);
  if (rxDraft.ok && rxDraft.data?.id) {
    pass('POST /prescriptions (draft)', 'advice+clinicalNote');
    const draftPut = await json('PUT', `/prescriptions/${rxDraft.data.id}`, {
      dx: 'Smoke HTN updated',
      advice: ['Low-salt diet', 'Exercise'],
      clinicalNote: 'Review in 3 weeks',
      lines: [{ name: 'Napa Extend', generic: 'Paracetamol', dose: '1+0+0', timing: 'After meal', duration: '7 days' }],
    }, doctorToken);
    if (draftPut.ok) pass('PUT /prescriptions/:id (draft)', 'doctor-owned');
    else fail('PUT /prescriptions/:id (draft)', `${draftPut.status}`);
    const draftLoad = await json('GET', `/patients/${DEMO.patientId}/prescriptions/draft`, null, doctorToken);
    if (draftLoad.ok && draftLoad.data?.draft?.clinicalNote?.includes('Review in 3 weeks')) {
      pass('GET /patients/:id/prescriptions/draft', 'restored after PUT');
    } else {
      fail('GET /patients/:id/prescriptions/draft', `${draftLoad.status} ${detail(draftLoad)}`);
    }
    const issued = await json('POST', `/prescriptions/${rxDraft.data.id}/issue`, {
      dx: 'Smoke HTN',
      advice: ['Low-salt diet'],
      clinicalNote: 'Review in 2 weeks',
    }, doctorToken);
    const token = issued.data?.shareToken;
    if (issued.ok && token) {
      pass('POST /prescriptions/:id/issue', 'with notes');
      const doctorRx = await json('GET', `/patients/${DEMO.patientId}/prescriptions?limit=5`, null, doctorToken);
      if (doctorRx.ok && Array.isArray(doctorRx.data?.items) && doctorRx.data.items.length > 0) {
        pass('GET /patients/:id/prescriptions', `${doctorRx.data.items.length} issued`);
      } else {
        fail('GET /patients/:id/prescriptions', `${doctorRx.status}`);
      }
      const pub = await json('GET', `/rx/${token}`);
      const adv = pub.data?.advice ?? [];
      const note = pub.data?.clinicalNote ?? '';
      if (pub.ok && Array.isArray(adv) && adv.some((a) => String(a).includes('Low-salt')) && String(note).includes('Review in 2 weeks')) {
        pass('GET /rx/:token', 'advice+clinicalNote');
      } else {
        fail('GET /rx/:token', detail(pub));
      }
    } else {
      fail('POST /prescriptions/:id/issue', `${issued.status}`);
    }
  } else {
    fail('POST /prescriptions (draft)', `${rxDraft.status}`);
  }

  const share = await json('POST', `/patients/${DEMO.patientId}/record-shares`, { daysValid: 1 }, doctorToken);
  if (share.ok && share.data?.shareCode) {
    pass('POST /patients/:id/record-shares', share.data.shareCode);
    const lookup = await json('GET', `/record-shares/lookup?code=${encodeURIComponent(share.data.shareCode)}`, null, doctorToken);
    if (lookup.ok) pass('GET /record-shares/lookup');
    else fail('GET /record-shares/lookup', `${lookup.status}`);
    if (share.data.id) {
      await json('DELETE', `/patients/${DEMO.patientId}/record-shares/${share.data.id}`, null, doctorToken);
    }
  } else {
    fail('POST /patients/:id/record-shares', `${share.status}`);
  }

  let patientToken;
  try {
    patientToken = await login('patient', DEMO.orgSlug, DEMO.patientPhone);
    pass('POST /auth/login (patient)');
    const meHistory = await json('GET', '/me/history', null, patientToken);
    if (meHistory.ok && Array.isArray(meHistory.data)) {
      const rxEvent = meHistory.data.find((e) => e.eventType === 'prescription_issued');
      pass('GET /me/history', rxEvent ? `${meHistory.data.length} events · prescription_issued` : `${meHistory.data.length} events`);
    } else fail('GET /me/history', `${meHistory.status}`);
    const meConditions = await json('GET', '/me/conditions', null, patientToken);
    if (meConditions.ok && Array.isArray(meConditions.data?.conditions)) {
      pass('GET /me/conditions', `${meConditions.data.problems?.length ?? 0} problems`);
    } else fail('GET /me/conditions', `${meConditions.status}`);
    const meRx = await json('GET', '/me/prescriptions', null, patientToken);
    if (meRx.ok && Array.isArray(meRx.data)) {
      pass('GET /me/prescriptions', `${meRx.data.length} issued`);
      const firstId = meRx.data[0]?.id;
      if (firstId) {
        const meRxDetail = await json('GET', `/me/prescriptions/${firstId}`, null, patientToken);
        if (meRxDetail.ok && meRxDetail.data?.lines?.length) pass('GET /me/prescriptions/:id', 'lines+dx');
        else fail('GET /me/prescriptions/:id', `${meRxDetail.status}`);
      }
    } else fail('GET /me/prescriptions', `${meRx.status}`);
    const meReports = await json('GET', '/me/reports', null, patientToken);
    if (meReports.ok && Array.isArray(meReports.data)) pass('GET /me/reports', `${meReports.data.length} files`);
    else fail('GET /me/reports', `${meReports.status}`);
    const meMeds = await json('GET', '/me/medicines', null, patientToken);
    if (meMeds.ok && Array.isArray(meMeds.data)) pass('GET /me/medicines', `${meMeds.data.length} doses`);
    else fail('GET /me/medicines', `${meMeds.status}`);
    const meAppts = await json('GET', '/me/appointments', null, patientToken);
    if (meAppts.ok && Array.isArray(meAppts.data)) pass('GET /me/appointments', `${meAppts.data.length} rows`);
    else fail('GET /me/appointments', `${meAppts.status}`);
  } catch (e) {
    fail('Patient /me/*', e.message);
  }

  let platformToken = process.env.SMOKE_PLATFORM_TOKEN;
  if (!platformToken && !process.env.SMOKE_SKIP_PLATFORM && DEMO.platformPassword) {
    try {
      platformToken = await login('backend_admin', DEMO.platformOrgSlug, DEMO.platformPhone, DEMO.platformPassword);
      pass('POST /auth/login (backend admin)');
    } catch {
      console.log('  · platform admin login skipped (use SMOKE_PLATFORM_TOKEN or seed platform org)');
    }
  }

  if (platformToken) {
    const payments = await json('GET', '/platform/payments', null, platformToken);
    if (payments.ok && Array.isArray(payments.data)) {
      pass('GET /platform/payments', `${payments.data.length} rows`);
      const paymentId = payments.data[0]?.id;
      if (paymentId) {
        const receiptRes = await fetch(`${API}/platform/payments/${paymentId}/receipt`, {
          headers: { Authorization: `Bearer ${platformToken}` },
        });
        const receiptHtml = await receiptRes.text();
        if (receiptRes.ok && receiptHtml.includes('<html')) pass('GET /platform/payments/:id/receipt', 'html');
        else fail('GET /platform/payments/:id/receipt', `${receiptRes.status}`);
      }
    } else fail('GET /platform/payments', `${payments.status} ${detail(payments)}`);

    const backups = await json('GET', '/platform/backups', null, platformToken);
    if (backups.ok && Array.isArray(backups.data)) pass('GET /platform/backups', `${backups.data.length} runs`);
    else fail('GET /platform/backups', `${backups.status}`);

    const integrations = await json('GET', '/integrations', null, platformToken);
    if (integrations.ok) pass('GET /integrations', 'ok');
    else fail('GET /integrations', `${integrations.status} ${detail(integrations)}`);

    const webhooks = await json('PUT', '/integrations/webhooks', {
      webhooks: [{ url: 'https://example.com/hooks/cc', events: ['payment.success'], enabled: true }],
    }, platformToken);
    if (webhooks.ok) pass('PUT /integrations/webhooks', 'saved');
    else fail('PUT /integrations/webhooks', `${webhooks.status}`);

    const threads = await json('GET', '/platform/messages', null, platformToken);
    if (threads.ok && Array.isArray(threads.data)) {
      pass('GET /platform/messages', `${threads.data.length} threads`);
      const t0 = threads.data[0];
      if (t0?.organizationId && t0?.patientId) {
        const thread = await json('GET', `/platform/messages/${t0.organizationId}/${t0.patientId}`, null, platformToken);
        if (thread.ok && Array.isArray(thread.data)) pass('GET /platform/messages/:org/:patient', `${thread.data.length} msgs`);
        else fail('GET /platform/messages/:org/:patient', `${thread.status}`);
      }
    } else fail('GET /platform/messages', `${threads.status}`);
  }

  /* ── Hospital management ──────────────────────────────────────────────────
   *
   * Exercises the whole stay: structure, admit, the double-booking guard,
   * transfer, discharge. The guard is the point — it is the one rule the
   * subsystem rests on, and it is enforced by a partial unique index that a
   * careless migration could drop without anything else failing.
   */
  {
    const ownerToken = await login('org_owner', undefined, '01710000001', DEMO.password);

    const overview = await json('GET', '/org/hospital/overview', null, ownerToken);
    if (overview.ok && Array.isArray(overview.data?.kpis)) pass('GET /org/hospital/overview', `${overview.data.kpis.length} kpis`);
    else fail('GET /org/hospital/overview', `${overview.status}`);

    const stamp = Date.now();
    const ward = await json('POST', '/org/hospital/wards', { name: `Smoke ${stamp}`, kind: 'general' }, ownerToken);
    if (ward.ok && ward.data?.id) pass('POST /org/hospital/wards', ward.data.name);
    else fail('POST /org/hospital/wards', detail(ward));

    if (ward.data?.id) {
      const wardId = ward.data.id;
      const bedA = await json('POST', '/org/hospital/beds', { wardId, label: 'A', dailyRateBdt: 1200 }, ownerToken);
      const bedB = await json('POST', '/org/hospital/beds', { wardId, label: 'B', dailyRateBdt: 1200 }, ownerToken);
      if (bedA.ok && bedB.ok) pass('POST /org/hospital/beds', '2 beds');
      else fail('POST /org/hospital/beds', detail(bedA));

      const people = await json('GET', '/patients?limit=2', null, ownerToken);
      const roster = people.data?.items ?? people.data ?? [];
      const p1 = roster[0]?.id;
      const p2 = roster[1]?.id;

      if (bedA.data?.id && p1 && p2) {
        const first = await json('POST', '/org/hospital/admissions', { patientId: p1, bedId: bedA.data.id, reason: 'smoke' }, ownerToken);
        if (first.ok) pass('POST /org/hospital/admissions', 'admitted');
        else fail('POST /org/hospital/admissions', detail(first));

        // The guard: a second patient into the same bed must be refused.
        const clash = await json('POST', '/org/hospital/admissions', { patientId: p2, bedId: bedA.data.id }, ownerToken);
        if (clash.status === 409) pass('bed double-booking refused', '409');
        else fail('bed double-booking refused', `expected 409, got ${clash.status}`);

        // And the same patient cannot hold two beds at once.
        if (bedB.data?.id) {
          const twice = await json('POST', '/org/hospital/admissions', { patientId: p1, bedId: bedB.data.id }, ownerToken);
          if (twice.status === 409) pass('double admission refused', '409');
          else fail('double admission refused', `expected 409, got ${twice.status}`);
        }

        const admissionId = first.data?.id;
        if (admissionId && bedB.data?.id) {
          const moved = await json('POST', `/org/hospital/admissions/${admissionId}/transfer`, { toBedId: bedB.data.id }, ownerToken);
          if (moved.ok) pass('POST /org/hospital/admissions/:id/transfer', 'moved');
          else fail('POST /org/hospital/admissions/:id/transfer', detail(moved));

          const out = await json('POST', `/org/hospital/admissions/${admissionId}/discharge`, { dischargeType: 'recovered' }, ownerToken);
          if (out.ok) pass('POST /org/hospital/admissions/:id/discharge', 'discharged');
          else fail('POST /org/hospital/admissions/:id/discharge', detail(out));

          // A discharged bed turns over rather than going straight back to free.
          const beds = await json('GET', `/org/hospital/beds?wardId=${wardId}`, null, ownerToken);
          const vacated = (beds.data ?? []).find((b) => b.id === bedB.data.id);
          if (vacated?.status === 'cleaning') pass('discharged bed goes to cleaning', vacated.status);
          else fail('discharged bed goes to cleaning', `status=${vacated?.status}`);
        }
      } else {
        fail('hospital admissions', 'need two patients to test');
      }
    }
  }

  /* ── Hospital access by role ──────────────────────────────────────────────
   *
   * "Every portal has the hospital" must never become "every role may change
   * it". These checks pin the boundary: a technologist can find which bed a
   * sample belongs to but cannot admit anyone, and a patient can see their own
   * stay but not the ward list, which is other people's medical information.
   */
  {
    // Say why it skipped. Swallowing the error and reporting "not in this seed"
    // was wrong in both directions: a rate-limited login looked like a missing
    // account, and a genuinely missing account would look the same.
    let labToken = null;
    let labWhy = '';
    try {
      labToken = await login('lab_tech', undefined, '01799001122', DEMO.password);
    } catch (e) {
      labWhy = e instanceof Error ? e.message.slice(0, 80) : String(e);
    }
    if (labToken) {
      const read = await json('GET', '/org/hospital/beds', null, labToken);
      if (read.ok) pass('lab_tech may read the bed board', `${(read.data ?? []).length} beds`);
      else fail('lab_tech may read the bed board', `${read.status}`);

      const write = await json('POST', '/org/hospital/admissions', { patientId: 'x', bedId: 'y' }, labToken);
      if (write.status === 403) pass('lab_tech may NOT admit', '403');
      else fail('lab_tech may NOT admit', `expected 403, got ${write.status}`);
    } else {
      pass('lab_tech hospital access', `skipped — ${labWhy}`);
    }
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed\n`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
