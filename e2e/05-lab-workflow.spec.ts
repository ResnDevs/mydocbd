import { test, expect } from '@playwright/test';
import { apiJson, injectSession, loginAs, readSeedState, trackPageErrors } from './helpers';

test('lab order → result → verify → release', async ({ page, request }) => {
  const assertNoErrors = trackPageErrors(page);
  const state = readSeedState();
  const doctor = await loginAs(request, 'doctor');
  const labTech = await loginAs(request, 'labTech');
  const pathologist = await loginAs(request, 'pathologist');

  // 1. Create a lab order for Haemoglobin
  const order = await apiJson<{ id: string; items?: Array<{ id: string; testId?: string }> }>(
    request,
    'POST',
    'lab-orders',
    doctor.accessToken,
    {
      patientId: state.fixtures.patientId,
      testIds: [state.fixtures.labTestId],
      tests: ['Haemoglobin'],
    },
  );
  expect(order.id).toBeTruthy();

  // 2. Collect specimen and receive at the bench
  await apiJson(request, 'POST', `lab/orders/${order.id}/collect`, labTech.accessToken, {
    specimenType: 'EDTA blood',
  });
  await apiJson(request, 'POST', `lab/orders/${order.id}/specimen`, labTech.accessToken, {
    specimenType: 'EDTA blood',
  });

  // 3. Enter Haemoglobin result (13.4 g/dL)
  await apiJson(request, 'PUT', `lab/orders/${order.id}/results`, labTech.accessToken, {
    results: [
      {
        testId: state.fixtures.labTestId,
        orderItemId: order.items?.[0]?.id,
        analyte: 'Haemoglobin',
        value: '13.4',
        unit: 'g/dL',
      },
    ],
  });

  // 4. Pathologist verifies (held first), then releases
  await apiJson(request, 'POST', `lab/orders/${order.id}/verify`, pathologist.accessToken, {
    hold: true,
  });
  const released = await apiJson<{ deliveredAt?: string; status?: string }>(
    request,
    'POST',
    `lab/orders/${order.id}/release`,
    pathologist.accessToken,
    {},
  );
  expect(released.deliveredAt || released.status).toBeTruthy();

  // 5. Verify Lab Order page renders the released result in the browser
  await injectSession(page, pathologist);
  await page.goto(`/lab/orders/${order.id}`);
  await expect(page.getByText(/Haemoglobin/i).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('textbox', { name: /Haemoglobin/i })).toHaveValue('13.4');
  await expect(page.getByRole('status')).toContainText(/Released/i);

  assertNoErrors();
});
