import { test, expect } from '@playwright/test';
import { apiJson, injectSession, loginAs, trackPageErrors } from './helpers';

test('payroll run → approve (two-person rule)', async ({ page, request }) => {
  const assertNoErrors = trackPageErrors(page);
  const admin = await loginAs(request, 'admin');
  const approver = await loginAs(request, 'approver');

  // Previous calendar month (guaranteed begun, safe to prepare & approve)
  const now = new Date();
  const prev = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const period = `${prev.getUTCFullYear()}-${String(prev.getUTCMonth() + 1).padStart(2, '0')}`;

  // 1. Admin prepares the draft payroll run
  const run = await apiJson<{ id: string; period: string; status: string; netBdt: number }>(
    request,
    'POST',
    'hr/payroll/runs',
    admin.accessToken,
    { period },
  );
  expect(run.status).toBe('draft');
  expect(run.netBdt).toBeGreaterThan(0);

  // 2. Preparer cannot approve their own payroll run (403)
  const selfApprove = await request.post(
    `${(process.env.API_BASE ?? 'http://127.0.0.1:3000').replace(/\/$/, '')}/api/v1/hr/payroll/runs/${run.id}/approve`,
    { headers: { Authorization: `Bearer ${admin.accessToken}` } },
  );
  expect(selfApprove.status()).toBe(403);

  // 3. Second approver approves the payroll run (posts to ledger & accrues gratuity)
  const approved = await apiJson<{ id: string; status: string; approvedByName: string }>(
    request,
    'POST',
    `hr/payroll/runs/${run.id}/approve`,
    approver.accessToken,
  );
  expect(approved.status).toBe('approved');
  expect(approved.approvedByName).toBeTruthy();

  // 4. Verify Admin HR console renders the approved payroll run
  await injectSession(page, admin);
  await page.goto('/admin/hr');
  await expect(page.getByText(/E2E Staff Nurse|Payroll/i).first()).toBeVisible({ timeout: 15_000 });

  assertNoErrors();
});
