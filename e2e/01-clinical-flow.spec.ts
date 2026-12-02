import { test, expect } from '@playwright/test';
import { apiJson, injectSession, loginAs, readSeedState, trackPageErrors } from './helpers';

test('register → queue → prescribe → dispense', async ({ page, request }) => {
  const assertNoErrors = trackPageErrors(page);
  const state = readSeedState();
  const desk = await loginAs(request, 'desk');
  const doctor = await loginAs(request, 'doctor');

  // 1. Register a fresh patient
  const uniqueName = `E2E Patient ${Date.now().toString().slice(-5)}`;
  const created = await apiJson<{ id: string; name: string }>(request, 'POST', 'patients', desk.accessToken, {
    name: uniqueName,
    age: 34,
    sex: 'M',
    blood: 'A+',
    phone: `0189${Date.now().toString().slice(-7)}`,
  });
  expect(created.id).toBeTruthy();

  // 2. Check into the chamber queue and verify it renders on the Doctor Queue page
  await apiJson(request, 'POST', 'queue/check-in', desk.accessToken, {
    chamberId: state.fixtures.chamberId,
    patientId: created.id,
    initialDiagnosis: 'Fever and cough',
  });

  await injectSession(page, doctor);
  await page.goto('/app/queue');
  await expect(page.getByText(uniqueName).first()).toBeVisible({ timeout: 15_000 });

  // 3. Draft & issue prescription with C/C and medicine, then verify public Rx page
  const draft = await apiJson<{ id: string }>(request, 'POST', 'prescriptions', doctor.accessToken, {
    patientId: created.id,
    chamberId: state.fixtures.chamberId,
    chiefComplaints: ['Fever for 3 days'],
    dx: 'Acute viral fever',
    advice: ['Hydration and rest'],
    followUpDays: 5,
    lines: [{ name: 'Napa 500 mg', generic: 'Paracetamol', dose: '1+1+1', timing: 'After meal', duration: '5 days' }],
  });
  const issued = await apiJson<{ id: string; shareToken: string }>(
    request,
    'POST',
    `prescriptions/${draft.id}/issue`,
    doctor.accessToken,
    { dx: 'Acute viral fever', advice: ['Hydration and rest'] },
  );
  expect(issued.shareToken).toBeTruthy();

  await page.goto(`/rx/${issued.shareToken}`);
  await expect(page.getByText(/Acute viral fever/i).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/Napa 500 mg/i).first()).toBeVisible();

  // 4. Find the pharmacy order created by issuing the Rx, dispense with stock deduction, and verify Desk Pharmacy UI
  const ordersRes = await apiJson<{ items?: Array<{ id: string; prescriptionId?: string; status: string }> }>(
    request,
    'GET',
    'pharmacy/orders',
    desk.accessToken,
  );
  const order = (ordersRes.items ?? []).find((o) => o.prescriptionId === issued.id);
  expect(order, 'Issuing a prescription should create a pharmacy order').toBeTruthy();

  await apiJson(request, 'POST', `pharmacy/orders/${order!.id}/dispense`, desk.accessToken, {
    lines: [{ itemId: state.fixtures.stockItemId, quantity: 5 }],
  });

  await injectSession(page, desk);
  await page.goto('/desk/pharmacy');
  await expect(page.getByText(uniqueName).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/dispensed/i).first()).toBeVisible();

  assertNoErrors();
});
