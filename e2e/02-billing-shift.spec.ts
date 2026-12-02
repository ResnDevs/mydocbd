import { test, expect } from '@playwright/test';
import { apiJson, injectSession, loginAs, readSeedState, trackPageErrors } from './helpers';

test('invoice → payment → credit note → shift close', async ({ page, request }) => {
  const assertNoErrors = trackPageErrors(page);
  const state = readSeedState();
  const desk = await loginAs(request, 'desk');
  const admin = await loginAs(request, 'admin');

  // 1. Open cashier shift for desk (float 2000 BDT)
  const shift = await apiJson<{ id: string; openingFloatBdt: number }>(
    request,
    'POST',
    'cashier/shifts',
    desk.accessToken,
    { openingFloatBdt: 2000 },
  );
  expect(shift.id).toBeTruthy();

  // 2. Create & issue invoice for 1000 BDT
  const inv = await apiJson<{ id: string; number: string; totalBdt: number }>(
    request,
    'POST',
    'invoices',
    desk.accessToken,
    {
      patientId: state.fixtures.patientId,
      lines: [{ description: 'Consultation', qty: 1, unitPriceBdt: 1000 }],
    },
  );
  expect(inv.totalBdt).toBe(1000);

  // 3. Record full cash payment (1000 BDT) into desk's open shift
  await apiJson(request, 'POST', `invoices/${inv.id}/payments`, desk.accessToken, {
    amountBdt: 1000,
    method: 'cash',
  });

  // 4. Issue credit note of 200 BDT (refunds 200 BDT in cash; uses admin with payment:refund)
  const cn = await apiJson<{ creditNote: { id: string; number: string }; refundedBdt: number }>(
    request,
    'POST',
    `invoices/${inv.id}/credit-notes`,
    admin.accessToken,
    { amountBdt: 200, reason: 'E2E partial adjustment', refundMethod: 'cash' },
  );
  expect(cn.creditNote.id).toBeTruthy();
  expect(cn.refundedBdt).toBe(200);

  // 5. Close desk's cashier shift with counted cash matching expected (2000 float + 1000 cash taken)
  const closed = await apiJson<{ id: string; varianceBdt: number }>(
    request,
    'POST',
    `cashier/shifts/${shift.id}/close`,
    desk.accessToken,
    { countedCashBdt: 3000, note: 'E2E shift balanced' },
  );
  expect(closed.varianceBdt).toBe(0);

  // 6. Verify invoice and billing UI render cleanly on /desk/billing
  await injectSession(page, desk);
  await page.goto('/desk/billing');
  await page.getByRole('combobox').first().selectOption({ label: 'All recent' });
  await expect(page.getByText(inv.number).first()).toBeVisible({ timeout: 15_000 });

  assertNoErrors();
});
