// Signs in every demo account against the local demo API (5 logins a minute
// are allowed) and writes tokens.json for record.mjs. Run from presentation/work.
import fs from 'node:fs';
const accounts = [
  ['platform', '01701077793', 'backend_admin'], ['owner', '01710000001', 'org_owner'], ['admin', '01710000003', 'admin'],
  ['doctor', '01711042309', 'doctor'], ['solo', '01710000007', 'doctor'], ['desk', '01816552091', 'assistant'],
  ['patient', '01710000005', 'patient'], ['frontdesk', '01720000001', 'assistant'], ['cashier', '01720000002', 'assistant'],
  ['nurse', '01720000003', 'assistant'], ['pharmacist', '01720000004', 'assistant'], ['labtech', '01720000005', 'lab_tech'],
  ['pathologist', '01720000006', 'lab_tech'], ['radiology', '01720000007', 'assistant'], ['accountant', '01720000008', 'admin'],
  ['hr', '01720000009', 'admin'], ['engineer', '01720000010', 'assistant'], ['bloodbank', '01720000011', 'assistant'],
  ['procurement', '01720000012', 'assistant'], ['quality', '01720000013', 'admin'], ['otnurse', '01720000014', 'assistant'],
];
const out = fs.existsSync('tokens.json') ? JSON.parse(fs.readFileSync('tokens.json', 'utf8')) : {};
for (const [key, contact, role] of accounts) {
  if (out[key]) continue;
  for (;;) {
    const r = await fetch('http://localhost:3009/api/v1/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ contact, password: 'demo1234', role }) });
    const j = await r.json();
    if (r.status === 429 || /Rate limit/.test(j.message ?? '')) { await new Promise((s) => setTimeout(s, 65000)); continue; }
    if (!j.accessToken) { console.log(key, 'FAILED', JSON.stringify(j).slice(0, 200)); break; }
    await new Promise((s) => setTimeout(s, 13000));
    out[key] = { accessToken: j.accessToken, user: j.user, home: j.home };
    fs.writeFileSync('tokens.json', JSON.stringify(out, null, 1));
    console.log(key, '->', j.home, j.user.name);
    break;
  }
}
console.log('done', Object.keys(out).length);
