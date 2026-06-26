import { test, expect } from '@playwright/test';

const API = `${(process.env.API_BASE ?? 'http://localhost:3000').replace(/\/$/, '')}/api/v1`;
const DEMO = {
  phone: process.env.SMOKE_PHONE ?? '01711042309',
  password: process.env.SMOKE_PASSWORD ?? 'demo1234',
  orgSlug: process.env.SMOKE_ORG_SLUG ?? 'popular-diagnostics',
  patientId: process.env.SMOKE_PATIENT_ID ?? 'P-1042',
};

async function apiLogin(role: string) {
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contact: DEMO.phone,
      password: DEMO.password,
      role,
      orgSlug: DEMO.orgSlug,
    }),
  });
  const data = await res.json();
  const token = data.accessToken ?? data.token;
  if (!res.ok || !token) throw new Error(`Login failed: ${res.status} ${JSON.stringify(data)}`);
  return token as string;
}

test('login page renders', async ({ page }) => {
  await page.goto('/login');
  await expect(page.locator('input, button').first()).toBeVisible();
});

test('prescribe → issue → public Rx', async ({ page, request }) => {
  const token = await apiLogin('doctor');
  const draft = await request.post(`${API}/prescriptions`, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    data: {
      patientId: DEMO.patientId,
      dx: 'E2E HTN',
      advice: ['Rest'],
      lines: [{ name: 'Napa', generic: 'Paracetamol', dose: '1+0+0', timing: 'After meal', duration: '3 days' }],
    },
  });
  expect(draft.ok()).toBeTruthy();
  const { id } = await draft.json();
  const issued = await request.post(`${API}/prescriptions/${id}/issue`, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    data: { dx: 'E2E HTN', advice: ['Rest'] },
  });
  expect(issued.ok()).toBeTruthy();
  const { shareToken } = await issued.json();
  expect(shareToken).toBeTruthy();
  await page.goto(`/rx/${shareToken}`);
  await expect(page.getByText(/E2E HTN|Napa|Paracetamol/i).first()).toBeVisible({ timeout: 15_000 });
});
