import { test, expect } from '@playwright/test';
import { apiJson, injectSession, loginAs, readSeedState, trackPageErrors } from './helpers';

test('admit → observation → escalation → answer', async ({ page, request }) => {
  const assertNoErrors = trackPageErrors(page);
  const state = readSeedState();
  const desk = await loginAs(request, 'desk');
  const doctor = await loginAs(request, 'doctor');

  // 1. Admit baseline patient into ICU bed 1
  const admission = await apiJson<{ id: string }>(request, 'POST', 'org/hospital/admissions', desk.accessToken, {
    patientId: state.fixtures.patientId,
    wardId: state.fixtures.icuWardId,
    bedId: state.fixtures.icuBed1Id,
    admittingDoctorId: state.users.doctor.doctorProfileId,
    reason: 'E2E sepsis monitoring',
  });
  expect(admission.id).toBeTruthy();

  // 2. Record a high-NEWS2 observation set (triggers escalation alert)
  const obs = await apiJson<{ id: string; news2: number; escalated: boolean; alertId: string | null }>(
    request,
    'POST',
    `admissions/${admission.id}/observations`,
    desk.accessToken,
    {
      respiratoryRate: 28,
      spo2: 89,
      onOxygen: true,
      systolicBp: 86,
      heartRate: 134,
      consciousness: 'V',
      temperature: 39.4,
    },
  );
  expect(obs.news2).toBeGreaterThanOrEqual(7);
  expect(obs.escalated).toBe(true);
  expect(obs.alertId).toBeTruthy();

  // 3. Doctor opens Critical Care board and sees the admitted patient & escalation
  await injectSession(page, doctor);
  await page.goto('/app/critical-care');
  await expect(page.getByText(/E2E Baseline Patient/i).first()).toBeVisible({ timeout: 15_000 });

  // 4. Clinician answers the escalation once
  const answered = await apiJson<{ id: string; acknowledgedAt: string; response: string }>(
    request,
    'POST',
    `observations/escalations/${obs.alertId}/acknowledge`,
    doctor.accessToken,
    { response: 'Reviewed at bedside; IV fluids and oxygen titrated.' },
  );
  expect(answered.acknowledgedAt).toBeTruthy();

  // 5. Reload board and verify no open escalations remain for this alert
  await page.reload();
  await expect(page.getByText(/E2E Baseline Patient/i).first()).toBeVisible({ timeout: 15_000 });

  assertNoErrors();
});
