/**
 * Dedicated scratch-database seed owned by the Phase 13 Playwright E2E suite.
 *
 * Refuses to run unless DATABASE_URL points at a local scratch database
 * (localhost / 127.0.0.1). Never point this at production.
 *
 * Usage:
 *   DATABASE_URL=postgresql://connectedcare:...@localhost:5433/cc_check npx tsx e2e/seed.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { prisma, seedRbac } from '@connected-care/db';
import { ensureChart } from '../backend/apps/api/src/lib/ledger.js';
import { deleteOrganization } from '../backend/apps/api/src/lib/organization.js';
import { nameKeyFields } from '../backend/apps/api/src/lib/name-key.js';

const dbUrl = process.env.DATABASE_URL ?? '';
if (!/^postgres(ql)?:\/\/[^/]*@(localhost|127\.0\.0\.1)(:\d+)?\//.test(dbUrl)) {
  console.error('Refusing: DATABASE_URL must point to a local scratch PostgreSQL database (localhost or 127.0.0.1).');
  process.exit(1);
}

const SLUG = 'e2e-suite';
const PASSWORD = 'e2e-Password-2026!';
const OUT_FILE = path.resolve(process.cwd(), 'e2e/.seed-state.json');

async function main() {
const existing = await prisma.organization.findUnique({ where: { slug: SLUG }, select: { id: true } });
if (existing) {
  await deleteOrganization(existing.id);
}

await seedRbac(prisma);
const passwordHash = await bcrypt.hash(PASSWORD, 10);

const org = await prisma.organization.create({
  data: {
    name: 'E2E Test Clinic',
    slug: SLUG,
    kind: 'org',
    timezone: 'Asia/Dhaka',
  },
});
const O = org.id;

const plan = await prisma.subscriptionPlan.findFirst({ where: { active: true } })
  ?? await prisma.subscriptionPlan.create({ data: { name: 'E2E Clinic Plan', priceBdt: 2000, active: true } });
await prisma.organizationSubscription.create({
  data: {
    organizationId: O,
    planId: plan.id,
    status: 'active',
    renewsAt: new Date(Date.now() + 90 * 86_400_000),
  },
});

await ensureChart(O);

const presetId = async (slug: string) =>
  (await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug }, select: { id: true } })).id;

const grantPresets = async (userId: string, slugs: string[]) => {
  for (const slug of slugs) {
    const roleId = await presetId(slug);
    await prisma.userAccessRole.create({ data: { userId, roleId } });
  }
};

async function createStaff(phone: string, name: string, role: string, presets: string[]) {
  const user = await prisma.user.create({
    data: { organizationId: O, phone, name, role: role as never, passwordHash },
  });
  if (role === 'assistant') {
    await prisma.assistantProfile.create({
      data: { userId: user.id, init: name.slice(0, 2).toUpperCase(), grad: 'linear-gradient(135deg,#8CB9F3,#252B60)' },
    });
  }
  await grantPresets(user.id, presets);
  return user;
}

const admin = await createStaff('01799000001', 'E2E Clinic Admin', 'admin', [
  'hr_manager',
  'hr_officer',
  'accountant',
  'cfo',
  'procurement_manager',
  'purchase_officer',
  'inventory_manager',
  'pharmacist',
  'cashier',
  'billing_officer',
  'ot_nurse',
  'consultant',
]);

const approver = await createStaff('01799000002', 'E2E Second Approver', 'admin', [
  'hr_manager',
  'cfo',
  'accountant',
  'procurement_manager',
]);

const doctorUser = await createStaff('01799000003', 'Dr. E2E Clinician', 'doctor', [
  'consultant',
  'medical_director',
  'ot_nurse',
]);

const doctorProfile = await prisma.doctorProfile.create({
  data: {
    userId: doctorUser.id,
    spec: 'Internal Medicine',
    bmdc: 'BMDC-E2E-001',
    init: 'DC',
    grad: 'linear-gradient(135deg,#8CB9F3,#252B60)',
    consultationFeeBdt: 1000,
  },
});

const chamber = await prisma.chamber.create({
  data: {
    organizationId: O,
    doctorId: doctorProfile.id,
    name: 'E2E Chamber 1',
    address: 'Dhanmondi, Dhaka',
    city: 'Dhaka',
    schedule: 'Sat–Thu 5pm–9pm',
  },
});
await prisma.queueState.create({ data: { chamberId: chamber.id } });

const desk = await createStaff('01799000004', 'E2E Front Desk', 'assistant', [
  'receptionist',
  'registration_officer',
  'cashier',
  'billing_officer',
  'pharmacist',
  'inventory_manager',
  'ward_nurse',
  'icu_staff',
  'purchase_officer',
  'ot_nurse',
]);

const labTech = await createStaff('01799000005', 'E2E Lab Technologist', 'lab_tech', [
  'lab_technologist',
  'phlebotomist',
]);

const pathologist = await createStaff('01799000006', 'Dr. E2E Pathologist', 'lab_tech', [
  'pathologist',
  'laboratory_director',
]);

// Baseline patient for flows that start mid-journey (billing, critical care, lab, theatre)
const basePatientName = 'E2E Baseline Patient';
const basePatient = await prisma.patient.create({
  data: {
    id: `P-E2E-${Date.now().toString().slice(-6)}`,
    organizationId: O,
    name: basePatientName,
    ...nameKeyFields(basePatientName),
    init: 'EB',
    age: 45,
    sex: 'M',
    blood: 'O+',
    phone: '01999000001',
  },
});

// ICU ward + 2 free beds
const icuWard = await prisma.ward.create({
  data: { organizationId: O, name: 'E2E ICU', kind: 'icu' } as never,
});
const icuBed1 = await prisma.bed.create({
  data: { organizationId: O, wardId: icuWard.id, label: 'ICU-1', status: 'free' } as never,
});
const icuBed2 = await prisma.bed.create({
  data: { organizationId: O, wardId: icuWard.id, label: 'ICU-2', status: 'free' } as never,
});

// Operating theatre
const theatre = await prisma.theatre.create({
  data: { organizationId: O, name: 'E2E OT-1' } as never,
});

// Lab test
const labTest = await prisma.labTest.create({
  data: {
    organizationId: O,
    code: 'HB',
    name: 'Haemoglobin',
    unit: 'g/dL',
    priceBdt: 400,
    ranges: { create: { low: 12.0, high: 16.0 } },
  },
});

// Inventory item + batch + ledger opening row for dispensing & procurement
const stockItem = await prisma.inventoryItem.create({
  data: { organizationId: O, name: 'Napa 500 mg', unit: 'tab', quantity: 100, reorderAt: 20 } as never,
});
const stockBatch = await prisma.stockBatch.create({
  data: {
    organizationId: O,
    itemId: stockItem.id,
    batchNo: 'E2E-B01',
    quantity: 100,
    receivedQty: 100,
    unitCostBdt: 2,
    expiresAt: new Date(Date.now() + 180 * 86_400_000),
  } as never,
});
await prisma.stockMovement.create({
  data: {
    organizationId: O,
    itemId: stockItem.id,
    batchId: stockBatch.id,
    delta: 100,
    balanceAfter: 100,
    reason: 'receive',
    note: 'E2E opening stock',
  } as never,
});

// Supplier & service item
const supplier = await prisma.supplier.create({
  data: { organizationId: O, name: 'E2E Pharma Ltd', phone: '01700009999', contactPerson: 'Sales Desk' } as never,
});
const serviceItem = await prisma.serviceItem.create({
  data: { organizationId: O, code: 'CONS', name: 'Consultation', priceBdt: 1000 } as never,
});

// Employee for payroll run
const employee = await prisma.employee.create({
  data: {
    organizationId: O,
    name: 'E2E Staff Nurse',
    designation: 'Staff Nurse',
    joinedAt: new Date(Date.UTC(2024, 0, 1)),
    basicBdt: 25_000,
    allowancesBdt: 5_000,
  } as never,
});

const state = {
  orgId: O,
  orgSlug: SLUG,
  password: PASSWORD,
  users: {
    admin: { id: admin.id, phone: admin.phone, role: 'admin', name: admin.name },
    approver: { id: approver.id, phone: approver.phone, role: 'admin', name: approver.name },
    doctor: { id: doctorUser.id, doctorProfileId: doctorProfile.id, phone: doctorUser.phone, role: 'doctor', name: doctorUser.name },
    desk: { id: desk.id, phone: desk.phone, role: 'assistant', name: desk.name },
    labTech: { id: labTech.id, phone: labTech.phone, role: 'lab_tech', name: labTech.name },
    pathologist: { id: pathologist.id, phone: pathologist.phone, role: 'lab_tech', name: pathologist.name },
  },
  fixtures: {
    chamberId: chamber.id,
    patientId: basePatient.id,
    icuWardId: icuWard.id,
    icuBed1Id: icuBed1.id,
    icuBed2Id: icuBed2.id,
    theatreId: theatre.id,
    labTestId: labTest.id,
    stockItemId: stockItem.id,
    supplierId: supplier.id,
    serviceItemId: serviceItem.id,
    employeeId: employee.id,
  },
};

fs.writeFileSync(OUT_FILE, JSON.stringify(state, null, 2));
console.log(`E2E seed ready (${SLUG}) -> ${OUT_FILE}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
