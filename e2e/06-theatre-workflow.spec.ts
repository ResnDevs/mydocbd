import { test, expect } from '@playwright/test';
import { apiJson, injectSession, loginAs, readSeedState, trackPageErrors } from './helpers';

test('theatre booking → pre-op → checklist → recovery', async ({ page, request }) => {
  const assertNoErrors = trackPageErrors(page);
  const state = readSeedState();
  const admin = await loginAs(request, 'admin');
  const doctor = await loginAs(request, 'doctor');

  // 1. Book a surgery case in E2E OT-1
  const start = new Date(Date.now() + 60 * 60_000);
  const end = new Date(start.getTime() + 90 * 60_000);
  const booked = await apiJson<{ id: string; procedure: string }>(
    request,
    'POST',
    'theatre/cases',
    admin.accessToken,
    {
      theatreId: state.fixtures.theatreId,
      patientId: state.fixtures.patientId,
      procedure: 'E2E Laparoscopic Appendicectomy',
      surgeonName: state.users.doctor.name,
      scheduledStart: start.toISOString(),
      scheduledEnd: end.toISOString(),
    },
  );
  expect(booked.id).toBeTruthy();

  // 2. Record anaesthetic pre-operative assessment with consent confirmed (gates sign-in)
  await apiJson(request, 'PUT', `theatre/cases/${booked.id}/pre-op`, doctor.accessToken, {
    asaGrade: 2,
    mallampati: 1,
    fastingSince: new Date(Date.now() - 8 * 3_600_000).toISOString(),
    allergies: 'None known',
    anticoagulants: false,
    consentConfirmed: true,
  });

  // 3. Complete WHO Surgical Safety Checklist phases in order (sign-in → time-out → start → sign-out → complete)
  await apiJson(request, 'POST', `theatre/cases/${booked.id}/checklist/sign-in`, admin.accessToken, {
    identityConfirmed: 'yes',
    siteMarked: 'yes',
    consentSigned: 'yes',
    anaesthesiaCheckComplete: 'yes',
    pulseOximeterOn: 'yes',
    allergiesChecked: 'yes',
    airwayRiskAssessed: 'yes',
    bloodLossRiskAssessed: 'yes',
  });
  await apiJson(request, 'POST', `theatre/cases/${booked.id}/checklist/time-out`, admin.accessToken, {
    teamIntroduced: 'yes',
    patientSiteProcedureConfirmed: 'yes',
    antibioticProphylaxisGiven: 'yes',
    criticalEventsReviewed: 'yes',
    imagingDisplayed: 'na',
  });
  await apiJson(request, 'POST', `theatre/cases/${booked.id}/start`, admin.accessToken);
  await apiJson(request, 'POST', `theatre/cases/${booked.id}/checklist/sign-out`, admin.accessToken, {
    procedureRecorded: 'yes',
    countsCorrect: 'yes',
    specimensLabelled: 'na',
    equipmentProblemsAddressed: 'yes',
    recoveryConcernsReviewed: 'yes',
  });
  await apiJson(request, 'POST', `theatre/cases/${booked.id}/complete`, admin.accessToken);

  // 4. Admit to recovery room, record Modified Aldrete = 10, discharge to ward
  await apiJson(request, 'POST', `theatre/cases/${booked.id}/recovery`, admin.accessToken, {
    handedOverByName: state.users.doctor.name,
    handoverNote: 'E2E stable post-op handover',
  });
  await apiJson(request, 'POST', `theatre/cases/${booked.id}/recovery/scores`, admin.accessToken, {
    activity: 2,
    respiration: 2,
    circulation: 2,
    consciousness: 2,
    saturation: 2,
  });
  const discharged = await apiJson<{ recovery?: { destination?: string } }>(
    request,
    'POST',
    `theatre/cases/${booked.id}/recovery/discharge`,
    admin.accessToken,
    { destination: 'ward' },
  );
  expect(discharged.recovery?.destination).toBe('ward');

  // 5. Verify Theatre UI displays the completed case
  await injectSession(page, admin);
  await page.goto('/admin/theatre');
  await expect(page.getByText(/E2E Laparoscopic Appendicectomy/i).first()).toBeVisible({ timeout: 15_000 });

  assertNoErrors();
});
