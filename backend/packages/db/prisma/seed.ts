import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { PrismaClient, UserRole } from '@prisma/client';
import { buildPatientContent, platformNavContent, platformNavContentBn } from '@connected-care/cms';
import { defaultThemeTokens } from '@connected-care/backend-shared';
import { seedCoreDrugs } from './seed-core-drugs.js';

const prisma = new PrismaClient();
const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../../../..');

async function storePassword(plain: string) {
  return { passwordHash: await bcrypt.hash(plain, 10) };
}

/**
 * The platform owner holds platform:administer over every organisation. Its
 * password was a literal in this file, and every run of the seed -- the
 * production setup endpoint included -- reset the owner back to it, so
 * changing it did not last. It now comes from SEED_OWNER_PASSWORD, is used only
 * when the account is first created, and is random when unset.
 */
async function ownerPassword() {
  const chosen = process.env.SEED_OWNER_PASSWORD?.trim();
  if (chosen && chosen.length < 12) throw new Error('SEED_OWNER_PASSWORD must be at least 12 characters');
  return storePassword(chosen || randomBytes(18).toString('base64url'));
}

async function seedContent(orgId: string | null, entries: Record<string, string>, locale: string) {
  for (const [key, value] of Object.entries(entries)) {
    const existing = await prisma.contentEntry.findFirst({
      where: { organizationId: orgId, locale, key },
    });
    if (existing) {
      await prisma.contentEntry.update({
        where: { id: existing.id },
        data: { value, version: { increment: 1 } },
      });
    } else {
      await prisma.contentEntry.create({
        data: { organizationId: orgId, locale, key, value },
      });
    }
  }
}

async function ensurePasswordPlainColumn() {
}

export async function runSeed() {
  await ensurePasswordPlainColumn();
  let patientContent = { en: {} as Record<string, string>, bn: {} as Record<string, string> };
  try {
    const enJson = JSON.parse(
      readFileSync(join(repoRoot, 'frontend/apps/patient-pwa/src/i18n/en.json'), 'utf8'),
    );
    const bnJson = JSON.parse(
      readFileSync(join(repoRoot, 'frontend/apps/patient-pwa/src/i18n/bn.json'), 'utf8'),
    );
    patientContent = buildPatientContent(enJson, bnJson);
  } catch {
    console.warn('Patient i18n files not found — skipping patient CMS seed');
  }

  await seedContent(null, platformNavContent, 'en');
  await seedContent(null, platformNavContentBn, 'bn');
  await seedContent(null, patientContent.en, 'en');
  await seedContent(null, patientContent.bn, 'bn');

  const org = await prisma.organization.upsert({
    where: { slug: 'popular-diagnostics' },
    create: {
      slug: 'popular-diagnostics',
      name: 'Popular Diagnostics Group',
      kind: 'org',
      seatLimit: 100,
      pricePerSeatBdt: 2000,
      supportPhone: '01711 000 000',
      timezone: 'Asia/Dhaka',
      settings: {
        queue: { tokenPrefix: 'A-', defaultConsultMinutes: 15 },
        compliance: { requireStaffOtp: true, auditClinicalAccess: true, bmdcRxFormat: true },
      },
      themeTokens: defaultThemeTokens,
      featureFlags: { teleconsult: true, aiChat: true, patientPwa: true },
    },
    update: {},
  });

  const demoPwd = await storePassword('demo1234');
  const ownerPwd = await ownerPassword();
  const demoPhone = '01711042309';

  const doctorUser = await prisma.user.upsert({
    where: {
      organizationId_phone_role: { organizationId: org.id, phone: demoPhone, role: UserRole.doctor },
    },
    create: {
      organizationId: org.id,
      phone: demoPhone,
      ...demoPwd,
      role: UserRole.doctor,
      name: 'Dr. Rezaul Ahmed',
      email: 'rezaul.ahmed@clinic.bd',
    },
    update: { ...demoPwd, name: 'Dr. Rezaul Ahmed' },
  });

  const doctorProfile = await prisma.doctorProfile.upsert({
    where: { userId: doctorUser.id },
    create: {
      userId: doctorUser.id,
      spec: 'Cardiology',
      bmdc: 'A-12345',
      init: 'RA',
      grad: 'linear-gradient(135deg,#8CB9F3,#252B60)',
    },
    update: {},
  });

  const assistantUser = await prisma.user.upsert({
    where: {
      organizationId_phone_role: {
        organizationId: org.id,
        phone: '01816552091',
        role: UserRole.assistant,
      },
    },
    create: {
      organizationId: org.id,
      phone: '01816552091',
      ...demoPwd,
      role: UserRole.assistant,
      name: 'Md. Rahim Uddin',
      email: 'rahim.u@clinic.bd',
    },
    update: {},
  });

  const assistantProfile = await prisma.assistantProfile.upsert({
    where: { userId: assistantUser.id },
    create: {
      userId: assistantUser.id,
      init: 'RU',
      grad: 'linear-gradient(135deg,#8CB9F3,#2563A8)',
    },
    update: {},
  });

  // SaaS rule: one phone → one portal. The patient logs in with a DISTINCT number
  // from the demo doctor, so no phone maps to two portals.
  const patientPhone = '01710000005';
  const patientUser = await prisma.user.upsert({
    where: {
      organizationId_phone_role: { organizationId: org.id, phone: patientPhone, role: UserRole.patient },
    },
    create: {
      organizationId: org.id,
      phone: patientPhone,
      ...demoPwd,
      role: UserRole.patient,
      name: 'Md. Shahidul Islam',
    },
    update: {},
  });

  // The clinic is owned by an ORG OWNER (not an admin). Org owners manage their own
  // organization's doctors from the /org portal and are billed per active doctor seat.
  const orgOwnerUser = await prisma.user.upsert({
    where: {
      organizationId_phone_role: { organizationId: org.id, phone: '01710000001', role: UserRole.org_owner },
    },
    create: {
      organizationId: org.id,
      phone: '01710000001',
      ...demoPwd,
      role: UserRole.org_owner,
      name: 'Popular Diagnostics — Owner',
      email: 'owner@popular.bd',
    },
    update: { ...demoPwd, name: 'Popular Diagnostics — Owner', email: 'owner@popular.bd' },
  });

  // The demo clinic's own administrator. Until this existed, the account
  // labelled "clinic admin" (01710000002) was platform staff in the platform
  // organisation, so every check "as the clinic admin" tested the wrong tenant.
  await prisma.user.upsert({
    where: { organizationId_phone_role: { organizationId: org.id, phone: '01710000003', role: UserRole.admin } },
    create: {
      organizationId: org.id,
      phone: '01710000003',
      ...demoPwd,
      role: UserRole.admin,
      name: 'Popular Diagnostics — Clinic Admin',
      email: 'admin@popular.bd',
    },
    update: {},
  });

  void orgOwnerUser;

  const chamber = await prisma.chamber.upsert({
    where: { id: 'c-dhanmondi-seed' },
    create: {
      id: 'c-dhanmondi-seed',
      organizationId: org.id,
      name: 'Dhanmondi Chamber',
      city: 'Dhaka',
      address: 'Popular Diagnostics, Road 2',
      schedule: 'Sat–Thu · 6–9 PM',
      doctorId: doctorProfile.id,
    },
    update: { doctorId: doctorProfile.id },
  });

  const queueState = await prisma.queueState.upsert({
    where: { chamberId: chamber.id },
    create: { chamberId: chamber.id, nextTokenNumber: 13 },
    update: {},
  });

  await prisma.queueEntry.deleteMany({ where: { chamberId: chamber.id } });
  const waitingPatients = await prisma.patient.findMany({
    where: { organizationId: org.id },
    take: 3,
  });
  for (let i = 0; i < waitingPatients.length; i++) {
    const p = waitingPatients[i];
    await prisma.queueEntry.create({
      data: {
        chamberId: chamber.id,
        patientId: p.id,
        token: `A-${10 + i}`,
        meta: `${p.age}${p.sex} · ${p.blood}`,
        status: i === 0 ? 'in_progress' : 'waiting',
        sortOrder: i,
      },
    });
    if (i === 0) {
      const entry = await prisma.queueEntry.findFirst({
        where: { chamberId: chamber.id, patientId: p.id },
      });
      if (entry) {
        await prisma.queueState.update({
          where: { id: queueState.id },
          data: { currentEntryId: entry.id },
        });
      }
    }
  }

  await prisma.doctorAssistantLink.upsert({
    where: { doctorId_assistantId: { doctorId: doctorProfile.id, assistantId: assistantProfile.id } },
    create: {
      doctorId: doctorProfile.id,
      assistantId: assistantProfile.id,
      chamberIds: [chamber.id],
      perms: ['appts', 'register', 'queue', 'reports'],
      status: 'active',
    },
    update: {},
  });

  await prisma.assistantContext.upsert({
    where: { assistantId: assistantProfile.id },
    create: {
      assistantId: assistantProfile.id,
      doctorId: doctorProfile.id,
      chamberId: chamber.id,
    },
    update: { doctorId: doctorProfile.id, chamberId: chamber.id },
  });

  const patient = await prisma.patient.upsert({
    where: { id: 'P-1042' },
    create: {
      id: 'P-1042',
      organizationId: org.id,
      name: 'Md. Shahidul Islam',
      nameBn: 'মোঃ শহিদুল ইসলাম',
      init: 'শ',
      age: 52,
      sex: 'M',
      blood: 'B+',
      phone: patientPhone,
      conditions: ['Hypertension', 'Type 2 Diabetes'],
      allergies: ['Penicillin'],
      vitals: { bp: '148/92', pulse: 82, bmi: 27.4, hba1c: 7.8 },
    },
    update: {},
  });

  await prisma.patientProfile.upsert({
    where: { userId: patientUser.id },
    create: { userId: patientUser.id, patientId: patient.id },
    update: {},
  });

  const meds = [
    { name: 'Amdocal', generic: 'Amlodipine', timeOfDay: 'morning', whenText: 'After breakfast' },
    { name: 'Comet XR', generic: 'Metformin', timeOfDay: 'morning', whenText: 'After breakfast' },
    { name: 'Comet XR', generic: 'Metformin', timeOfDay: 'night', whenText: 'After dinner' },
    { name: 'Atova', generic: 'Atorvastatin', timeOfDay: 'night', whenText: 'At bedtime' },
  ];
  await prisma.medicineDose.deleteMany({ where: { patientId: patient.id } });
  for (const m of meds) {
    await prisma.medicineDose.create({ data: { patientId: patient.id, ...m } });
  }

  // Global BD medicine catalog (core brands; full medex: npm run db:import-medicines)
  await seedCoreDrugs(prisma);

  const starterPlan = await prisma.subscriptionPlan.upsert({
    where: { id: 'plan-starter' },
    create: {
      id: 'plan-starter',
      name: 'Starter',
      priceBdt: 2499,
      features: ['500 patients', '1 assistant', 'Queue & appointments'],
      active: true,
    },
    update: {},
  });
  await prisma.subscriptionPlan.upsert({
    where: { id: 'plan-professional' },
    create: {
      id: 'plan-professional',
      name: 'Professional',
      priceBdt: 4999,
      features: ['Unlimited patients', '3 assistants', 'AI assistant', 'Analytics'],
      active: true,
    },
    update: {},
  });

  await prisma.organizationSubscription.upsert({
    where: { organizationId: org.id },
    create: {
      organizationId: org.id,
      planId: starterPlan.id,
      status: 'active',
      renewsAt: new Date(Date.now() + 30 * 86400000),
    },
    update: {},
  });

  const platformOrg = await prisma.organization.upsert({
    where: { slug: 'connected-care-platform' },
    create: {
      slug: 'connected-care-platform',
      name: 'Connected Care Platform',
      supportPhone: '01711 000 001',
      timezone: 'Asia/Dhaka',
      settings: { platformOwner: true },
      themeTokens: defaultThemeTokens,
      featureFlags: { platformAdmin: true, crossClinicSharing: true },
    },
    update: {},
  });

  // Platform OWNER — backend console (/backend)
  await prisma.user.deleteMany({
    where: { organizationId: platformOrg.id, role: UserRole.backend_admin, phone: { not: '01701077793' } },
  });
  await prisma.user.upsert({
    where: {
      organizationId_phone_role: {
        organizationId: platformOrg.id,
        phone: '01701077793',
        role: UserRole.backend_admin,
      },
    },
    create: {
      organizationId: platformOrg.id,
      phone: '01701077793',
      ...ownerPwd,
      role: UserRole.backend_admin,
      name: 'Backend Admin (Owner)',
      email: 'owner@connectedcare.health',
    },
    update: { name: 'Backend Admin (Owner)', email: 'owner@connectedcare.health' },
  });

  // Platform STAFF admin — elevated cross-org operations (/admin) but NOT billing/owner powers.
  await prisma.user.upsert({
    where: {
      organizationId_phone_role: {
        organizationId: platformOrg.id,
        phone: '01710000002',
        role: UserRole.admin,
      },
    },
    create: {
      organizationId: platformOrg.id,
      phone: '01710000002',
      ...demoPwd,
      role: UserRole.admin,
      name: 'Platform Staff (Admin)',
      email: 'staff@connectedcare.health',
    },
    update: { ...demoPwd, name: 'Platform Staff (Admin)', email: 'staff@connectedcare.health' },
  });

  const sampleDonors = [
    { name: 'Karim Hassan', mobile: '01711223344', bloodGroup: 'O+', area: 'Dhanmondi', district: 'Dhaka', division: 'Dhaka', gender: 'M' },
    { name: 'Fatima Akter', mobile: '01822334455', bloodGroup: 'A+', area: 'Mirpur', district: 'Dhaka', division: 'Dhaka', gender: 'F' },
    { name: 'Rahim Uddin', mobile: '01933445566', bloodGroup: 'B+', area: 'Agrabad', district: 'Chattogram', division: 'Chattogram', gender: 'M' },
    { name: 'Nusrat Jahan', mobile: '01644556677', bloodGroup: 'AB-', area: 'Zindabazar', district: 'Sylhet', division: 'Sylhet', gender: 'F' },
    { name: 'Sabbir Ahmed', mobile: '01555667788', bloodGroup: 'O-', area: 'Uttara', district: 'Dhaka', division: 'Dhaka', gender: 'M' },
  ];
  for (const d of sampleDonors) {
    const existing = await prisma.bloodDonor.findFirst({
      where: { organizationId: org.id, mobile: d.mobile },
    });
    if (!existing) {
      await prisma.bloodDonor.create({
        data: {
          organizationId: org.id,
          ...d,
          availability: 'available',
          active: true,
          lastDonationAt: new Date(Date.now() - 120 * 24 * 60 * 60 * 1000),
        },
      });
    }
  }

  // Extra clinic doctors so the organization portal shows a real roster (billed per seat).
  const extraClinicDoctors = [
    { phone: '01710000011', name: 'Dr. Sumaiya Karim', spec: 'Pediatrics', init: 'SK', bmdc: 'A-22311', city: 'Dhaka' },
    { phone: '01710000012', name: 'Dr. Tanvir Hasan', spec: 'Orthopedics', init: 'TH', bmdc: 'A-22312', city: 'Dhaka' },
  ];
  for (const d of extraClinicDoctors) {
    const u = await prisma.user.upsert({
      where: { organizationId_phone_role: { organizationId: org.id, phone: d.phone, role: UserRole.doctor } },
      create: { organizationId: org.id, phone: d.phone, ...demoPwd, role: UserRole.doctor, name: d.name, email: `${d.init.toLowerCase()}@popular.bd` },
      update: { ...demoPwd, name: d.name },
    });
    const prof = await prisma.doctorProfile.upsert({
      where: { userId: u.id },
      create: { userId: u.id, spec: d.spec, bmdc: d.bmdc, init: d.init, grad: 'linear-gradient(135deg,#8CB9F3,#252B60)' },
      update: {},
    });
    await prisma.chamber.upsert({
      where: { id: `c-${d.init.toLowerCase()}-seed` },
      create: { id: `c-${d.init.toLowerCase()}-seed`, organizationId: org.id, name: `${d.name} Chamber`, city: d.city, address: 'Popular Diagnostics, Road 2', schedule: 'Sat–Thu · 5–8 PM', doctorId: prof.id },
      update: {},
    });
  }

  // A SOLO individual doctor — their own private org (kind='solo'), gated on their own
  // subscription which the backend owner grants/revokes.
  const soloOrg = await prisma.organization.upsert({
    where: { slug: 'dr-mahbub-solo' },
    create: { slug: 'dr-mahbub-solo', name: 'Dr. Mahbub Rahman (Solo)', kind: 'solo', seatLimit: 1, pricePerSeatBdt: 2000, timezone: 'Asia/Dhaka', themeTokens: defaultThemeTokens },
    update: {},
  });
  const soloDoctorUser = await prisma.user.upsert({
    where: { organizationId_phone_role: { organizationId: soloOrg.id, phone: '01710000007', role: UserRole.doctor } },
    create: { organizationId: soloOrg.id, phone: '01710000007', ...demoPwd, role: UserRole.doctor, name: 'Dr. Mahbub Rahman', email: 'mahbub@solo.bd' },
    update: { ...demoPwd, name: 'Dr. Mahbub Rahman' },
  });
  const soloProfile = await prisma.doctorProfile.upsert({
    where: { userId: soloDoctorUser.id },
    create: { userId: soloDoctorUser.id, spec: 'General Medicine', bmdc: 'A-30007', init: 'MR', grad: 'linear-gradient(135deg,#3F7A68,#1d4036)' },
    update: {},
  });
  await prisma.chamber.upsert({
    where: { id: 'c-solo-mahbub-seed' },
    create: { id: 'c-solo-mahbub-seed', organizationId: soloOrg.id, name: 'Mahbub Clinic', city: 'Dhaka', address: 'Mirpur 10', schedule: 'Daily · 6–9 PM', doctorId: soloProfile.id },
    update: {},
  });
  await prisma.doctorSubscription.upsert({
    where: { doctorId: soloProfile.id },
    create: { doctorId: soloProfile.id, planId: starterPlan.id, status: 'active', renewsAt: new Date(Date.now() + 30 * 86400000), note: 'Seed: active solo doctor' },
    update: {},
  });

  console.log('Seed complete:', { org: org.slug, platform: platformOrg.slug, doctor: doctorUser.phone, chamber: chamber.id, soloDoctor: soloDoctorUser.phone });
}

/** Fast path for production /setup/seed — demo login accounts only (<30s on Vercel). */
export async function runDemoAuthSeed() {
  await ensurePasswordPlainColumn();
  const org = await prisma.organization.upsert({
    where: { slug: 'popular-diagnostics' },
    create: {
      slug: 'popular-diagnostics',
      name: 'Popular Diagnostics Group',
      kind: 'org',
      seatLimit: 100,
      pricePerSeatBdt: 2000,
      supportPhone: '01711 000 000',
      timezone: 'Asia/Dhaka',
      settings: {
        queue: { tokenPrefix: 'A-', defaultConsultMinutes: 15 },
        compliance: { requireStaffOtp: true, auditClinicalAccess: true, bmdcRxFormat: true },
      },
      themeTokens: defaultThemeTokens,
      featureFlags: { teleconsult: true, aiChat: true, patientPwa: true },
    },
    update: {},
  });

  const demoPwd = await storePassword('demo1234');
  const ownerPwd = await ownerPassword();

  const doctorUser = await prisma.user.upsert({
    where: {
      organizationId_phone_role: { organizationId: org.id, phone: '01711042309', role: UserRole.doctor },
    },
    create: {
      organizationId: org.id,
      phone: '01711042309',
      ...demoPwd,
      role: UserRole.doctor,
      name: 'Dr. Rezaul Ahmed',
      email: 'rezaul.ahmed@clinic.bd',
    },
    update: { ...demoPwd, name: 'Dr. Rezaul Ahmed' },
  });

  await prisma.doctorProfile.upsert({
    where: { userId: doctorUser.id },
    create: {
      userId: doctorUser.id,
      spec: 'Cardiology',
      bmdc: 'A-12345',
      init: 'RA',
      grad: 'linear-gradient(135deg,#8CB9F3,#252B60)',
    },
    update: {},
  });

  const assistantUser = await prisma.user.upsert({
    where: {
      organizationId_phone_role: { organizationId: org.id, phone: '01816552091', role: UserRole.assistant },
    },
    create: {
      organizationId: org.id,
      phone: '01816552091',
      ...demoPwd,
      role: UserRole.assistant,
      name: 'Md. Rahim Uddin',
      email: 'rahim.u@clinic.bd',
    },
    update: { ...demoPwd },
  });

  await prisma.assistantProfile.upsert({
    where: { userId: assistantUser.id },
    create: {
      userId: assistantUser.id,
      init: 'RU',
      grad: 'linear-gradient(135deg,#8CB9F3,#2563A8)',
    },
    update: {},
  });

  await prisma.user.upsert({
    where: {
      organizationId_phone_role: { organizationId: org.id, phone: '01710000005', role: UserRole.patient },
    },
    create: {
      organizationId: org.id,
      phone: '01710000005',
      ...demoPwd,
      role: UserRole.patient,
      name: 'Md. Shahidul Islam',
    },
    update: { ...demoPwd },
  });

  await prisma.user.upsert({
    where: {
      organizationId_phone_role: { organizationId: org.id, phone: '01710000001', role: UserRole.org_owner },
    },
    create: {
      organizationId: org.id,
      phone: '01710000001',
      ...demoPwd,
      role: UserRole.org_owner,
      name: 'Popular Diagnostics — Owner',
      email: 'owner@popular.bd',
    },
    update: { ...demoPwd },
  });

  // The demo clinic's own administrator. Until this existed, the account
  // labelled "clinic admin" (01710000002) was platform staff in the platform
  // organisation, so every check "as the clinic admin" tested the wrong tenant.
  await prisma.user.upsert({
    where: { organizationId_phone_role: { organizationId: org.id, phone: '01710000003', role: UserRole.admin } },
    create: {
      organizationId: org.id,
      phone: '01710000003',
      ...demoPwd,
      role: UserRole.admin,
      name: 'Popular Diagnostics — Clinic Admin',
      email: 'admin@popular.bd',
    },
    update: {},
  });

  const platformOrg = await prisma.organization.upsert({
    where: { slug: 'connected-care-platform' },
    create: {
      slug: 'connected-care-platform',
      name: 'Connected Care Platform',
      supportPhone: '01711 000 001',
      timezone: 'Asia/Dhaka',
      settings: { platformOwner: true },
      themeTokens: defaultThemeTokens,
      featureFlags: { platformAdmin: true, crossClinicSharing: true },
    },
    update: {},
  });

  await prisma.user.deleteMany({
    where: { organizationId: platformOrg.id, role: UserRole.backend_admin, phone: { not: '01701077793' } },
  });
  await prisma.user.upsert({
    where: {
      organizationId_phone_role: {
        organizationId: platformOrg.id,
        phone: '01701077793',
        role: UserRole.backend_admin,
      },
    },
    create: {
      organizationId: platformOrg.id,
      phone: '01701077793',
      ...ownerPwd,
      role: UserRole.backend_admin,
      name: 'Backend Admin (Owner)',
      email: 'owner@connectedcare.health',
    },
    update: {},
  });

  await prisma.user.upsert({
    where: {
      organizationId_phone_role: {
        organizationId: platformOrg.id,
        phone: '01710000002',
        role: UserRole.admin,
      },
    },
    create: {
      organizationId: platformOrg.id,
      phone: '01710000002',
      ...demoPwd,
      role: UserRole.admin,
      name: 'Platform Staff (Admin)',
      email: 'staff@connectedcare.health',
    },
    update: { ...demoPwd },
  });

  console.log('Demo auth seed complete:', { org: org.slug, platform: platformOrg.slug });
  await seedCoreDrugs(prisma);
}

const isDirectRun = process.argv[1]?.includes('seed');
if (isDirectRun) {
  runSeed()
    .catch((e) => {
      console.error(e);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
