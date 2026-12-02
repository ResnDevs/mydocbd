import { test, expect } from '@playwright/test';
import { apiJson, injectSession, loginAs, readSeedState, trackPageErrors } from './helpers';

test('requisition → tender → order → receipt → payment', async ({ page, request }) => {
  const assertNoErrors = trackPageErrors(page);
  const state = readSeedState();
  const desk = await loginAs(request, 'desk');
  const approver = await loginAs(request, 'approver');
  const admin = await loginAs(request, 'admin');

  // 1. Desk raises a purchase requisition
  const req = await apiJson<{ id: string; status: string }>(
    request,
    'POST',
    'procurement/requisitions',
    desk.accessToken,
    {
      note: 'E2E Napa restock',
      lines: [{ itemId: state.fixtures.stockItemId, quantity: 50 }],
    },
  );
  expect(req.status).toBe('pending');

  // 2. Second approver approves the requisition (two-person rule)
  const approved = await apiJson<{ id: string; status: string }>(
    request,
    'POST',
    `procurement/requisitions/${req.id}/approve`,
    approver.accessToken,
  );
  expect(approved.status).toBe('approved');

  // 3. Record supplier quotation and accept it into a draft PO
  const quote = await apiJson<{ id: string }>(
    request,
    'POST',
    `procurement/requisitions/${req.id}/quotations`,
    desk.accessToken,
    {
      supplierId: state.fixtures.supplierId,
      note: 'E2E quote',
      lines: [{ itemId: state.fixtures.stockItemId, quantity: 50, unitCostBdt: 3 }],
    },
  );

  const po = await apiJson<{ id: string; status: string; lines: Array<{ id: string }> }>(
    request,
    'POST',
    `procurement/quotations/${quote.id}/accept`,
    approver.accessToken,
    {},
  );
  expect(po.status).toBe('draft');
  const orderLineId = po.lines[0]!.id;

  // 4. Issue PO
  await apiJson(request, 'POST', `procurement/orders/${po.id}/issue`, admin.accessToken);

  // 5. Receive all 50 units into stock + ledger
  const receipt = await apiJson<{ receiptId: string; valueBdt: number }>(
    request,
    'POST',
    `procurement/orders/${po.id}/receipts`,
    desk.accessToken,
    {
      note: 'E2E delivery accepted',
      lines: [{ orderLineId, quantity: 50, batchNo: `E2E-RCV-${Date.now().toString().slice(-4)}` }],
    },
  );
  expect(receipt.valueBdt).toBe(150);

  // 6. Record supplier payment (150 BDT via bank)
  const paidPo = await apiJson<{ paidBdt: number; outstandingBdt: number }>(
    request,
    'POST',
    `procurement/orders/${po.id}/payments`,
    admin.accessToken,
    { amountBdt: 150, method: 'bank', reference: 'E2E-TXN-1' },
  );
  expect(paidPo.paidBdt).toBe(150);
  expect(paidPo.outstandingBdt).toBe(0);

  // 7. Verify Admin Procurement console renders the supplier & paid order
  await injectSession(page, admin);
  await page.goto('/admin/procurement');
  await expect(page.getByText(/· E2E Pharma Ltd/i).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/paid ৳150/i).first()).toBeVisible();

  assertNoErrors();
});
