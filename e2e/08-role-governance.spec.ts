import { test, expect } from '@playwright/test';
import { API_ROOT, apiJson, injectSession, loginAs, readSeedState, trackPageErrors } from './helpers';

test('role grant and escalation refusal', async ({ page, request }) => {
  const assertNoErrors = trackPageErrors(page);
  const state = readSeedState();
  const admin = await loginAs(request, 'admin');

  // 1. Create a facility role and grant it to desk
  const createdRole = await apiJson<{ id: string; name: string }>(
    request,
    'POST',
    'admin/roles',
    admin.accessToken,
    {
      name: `E2E Ward Clerk ${Date.now().toString().slice(-4)}`,
      description: 'Read-only ward visibility for E2E test',
      permissions: ['ward:read'],
    },
  );
  expect(createdRole.id).toBeTruthy();

  const granted = await apiJson<{ id: string }>(
    request,
    'POST',
    `admin/users/${state.users.desk.id}/roles`,
    admin.accessToken,
    { roleId: createdRole.id, reason: 'E2E temporary assignment' },
  );
  expect(granted.id).toBeTruthy();

  // 2. Verify refusal when a clinic admin attempts to confer platform authority (System Owner preset)
  const rolesRes = await apiJson<{ roles?: Array<{ id: string; slug?: string; name: string }> }>(
    request,
    'GET',
    'admin/roles',
    admin.accessToken,
  );
  const systemOwner = (rolesRes.roles ?? []).find((r) => r.slug === 'system_owner');
  if (systemOwner) {
    const escalated = await request.post(`${API_ROOT}/admin/users/${state.users.admin.id}/roles`, {
      headers: { Authorization: `Bearer ${admin.accessToken}`, 'Content-Type': 'application/json' },
      data: { roleId: systemOwner.id, reason: 'Should be refused' },
    });
    expect(escalated.status()).toBe(403);
  }

  // 3. Open /admin/roles in the browser, verify the newly created role appears and Staff access tab loads
  await injectSession(page, admin);
  await page.goto('/admin/roles');
  await expect(page.getByText(createdRole.name).first()).toBeVisible({ timeout: 15_000 });

  await page.getByRole('tab', { name: /Staff access/i }).click();
  await expect(page.getByText(state.users.desk.name).first()).toBeVisible({ timeout: 15_000 });
  await page.getByText(state.users.desk.name).first().click();
  await expect(page.getByText(createdRole.name).first()).toBeVisible({ timeout: 15_000 });

  assertNoErrors();
});
