/**
 * Demo data for the product walkthrough: dummy staff for every kind of job,
 * and a clinic with enough going on in every module that no page is empty.
 *
 * ⚠️ Writes a great deal of invented data. It refuses to run unless
 * DATABASE_URL names a database called cc_demo:
 *
 *   DATABASE_URL=postgresql://…/cc_demo npx tsx scripts/demo-seed.ts
 *
 * Run after `prisma migrate deploy` and `prisma/seed.ts`. Every account's
 * password is the seed's demo password. Each section stands alone: one that
 * fails says so and the rest still run.
 */
import bcrypt from 'bcryptjs';
import { prisma, seedRbac } from '@connected-care/db';
import { ensureChart } from '../apps/api/src/lib/ledger.js';
import { nameKeyFields } from '../apps/api/src/lib/name-key.js';

if (!/\/cc_demo(\?|$)/.test(process.env.DATABASE_URL ?? '')) {
  console.error('Refusing: DATABASE_URL must name the cc_demo database.');
  process.exit(1);
}

const DAY = 86_400_000;
const HOUR = 3_600_000;
const now = Date.now();
const ago = (days: number, hours = 0) => new Date(now - days * DAY - hours * HOUR);
const ahead = (days: number, hours = 0) => new Date(now + days * DAY + hours * HOUR);
const today = (h: number, m = 0) => {
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
};
const dateOnly = (d: Date) => new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
const failures: string[] = [];
async function section(name: string, run: () => Promise<void>) {
  try {
    await run();
    console.log(`  ok    ${name}`);
  } catch (err) {
    failures.push(name);
    console.log(`  FAIL  ${name}: ${(err as Error).message.split('\n').filter(Boolean).slice(-2).join(' | ').slice(0, 300)}`);
  }
}

const org = await prisma.organization.findUniqueOrThrow({ where: { slug: 'popular-diagnostics' } });
const O = org.id;
await seedRbac(prisma);
const passwordHash = await bcrypt.hash('demo1234', 10);
const preset = async (slug: string) => (await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug } })).id;
const grant = async (userId: string, slugs: string[]) => {
  for (const slug of slugs) {
    const roleId = await preset(slug);
    if (!(await prisma.userAccessRole.findFirst({ where: { userId, roleId } }))) await prisma.userAccessRole.create({ data: { userId, roleId } });
  }
};

const admin = await prisma.user.findFirstOrThrow({ where: { organizationId: O, role: 'admin' } });
const doctorUser = await prisma.user.findFirstOrThrow({ where: { organizationId: O, phone: '01711042309' } });
const doctor = await prisma.doctorProfile.findUniqueOrThrow({ where: { userId: doctorUser.id } });
const doctors = await prisma.doctorProfile.findMany({ where: { user: { organizationId: O } }, include: { user: true } });
const chamber = await prisma.chamber.findFirstOrThrow({ where: { organizationId: O } });
const deskUser = await prisma.user.findFirstOrThrow({ where: { organizationId: O, role: 'assistant' } });
const A = { id: admin.id, name: 'Clinic Admin' };

/* ── People: one login for each kind of job ─────────────────────────────── */
const STAFF: Array<[phone: string, name: string, role: string, presets: string[]]> = [
  ['01720000001', 'Farhana Yasmin (Front Desk)', 'assistant', ['receptionist', 'registration_officer']],
  ['01720000002', 'Kamrul Hasan (Cashier)', 'assistant', ['cashier', 'billing_officer']],
  ['01720000003', 'Nasrin Sultana (Staff Nurse)', 'assistant', ['ward_nurse', 'icu_staff']],
  ['01720000004', 'Shafiqul Islam (Pharmacist)', 'assistant', ['pharmacist', 'inventory_manager']],
  ['01720000005', 'Tahmina Akter (Lab Technologist)', 'lab_tech', ['lab_technologist', 'phlebotomist', 'blood_bank_technician']],
  ['01720000006', 'Dr. Anisur Rahman (Pathologist)', 'lab_tech', ['pathologist', 'laboratory_director']],
  ['01720000007', 'Rubel Mia (Radiology Technician)', 'assistant', ['radiology_technician']],
  ['01720000008', 'Sadia Afrin (Accountant)', 'admin', ['accountant', 'cfo']],
  ['01720000009', 'Mahfuza Khatun (HR Manager)', 'admin', ['hr_manager', 'hr_officer']],
  ['01720000010', 'Jahangir Alam (Biomedical Engineer)', 'assistant', ['biomedical_engineer', 'maintenance_officer']],
  ['01720000011', 'Sharmin Akter (Blood Bank Officer)', 'assistant', ['blood_bank_officer']],
  ['01720000012', 'Mizanur Rahman (Procurement)', 'assistant', ['procurement_manager', 'purchase_officer']],
  ['01720000013', 'Dr. Laila Arjumand (Quality & Infection Control)', 'admin', ['quality_manager', 'infection_control_officer']],
  ['01720000014', 'Sister Rokeya Begum (OT Nurse)', 'assistant', ['ot_nurse']],
];
const staff: Record<string, string> = {};
await section('staff logins', async () => {
  for (const [phone, name, role, presets] of STAFF) {
    const u = await prisma.user.upsert({
      where: { organizationId_phone_role: { organizationId: O, phone, role: role as never } },
      create: { organizationId: O, phone, role: role as never, name, passwordHash },
      update: { name, passwordHash },
    });
    staff[phone] = u.id;
    if (role === 'assistant' && !(await prisma.assistantProfile.findUnique({ where: { userId: u.id } }))) {
      await prisma.assistantProfile.create({ data: { userId: u.id, init: name.slice(0, 2).toUpperCase(), grad: 'linear-gradient(135deg,#8CB9F3,#252B60)' } });
    }
    await grant(u.id, presets);
  }
  // The clinic administrator and the demo doctor hold enough to open every module in one sitting.
  await grant(admin.id, ['super_administrator', 'accountant', 'cfo', 'hr_manager', 'hr_officer', 'biomedical_engineer', 'procurement_manager', 'purchase_officer', 'inventory_manager', 'infection_control_officer', 'quality_manager', 'blood_bank_officer', 'transfusion_officer', 'ot_nurse', 'radiology_technician', 'radiologist', 'laboratory_director', 'medical_records_officer', 'cashier', 'billing_officer', 'icu_staff', 'pharmacist', 'consultant']);
  await grant(doctorUser.id, ['consultant', 'transfusion_officer', 'radiologist', 'medical_director']);
  await grant(deskUser.id, ['receptionist', 'registration_officer', 'cashier', 'pharmacist', 'ward_nurse', 'biomedical_engineer', 'maintenance_officer', 'blood_bank_officer', 'purchase_officer', 'ot_nurse', 'radiology_technician', 'hr_officer']);
});

// The platform owner's password comes from SEED_OWNER_PASSWORD in the real seed; here, on the demo database only, it is the demo one.
await section('platform login', async () => {
  await prisma.user.updateMany({ where: { role: 'backend_admin' }, data: { passwordHash } });
});

/* ── Patients ────────────────────────────────────────────────────────────── */
const PEOPLE: Array<[name: string, age: number, sex: string, blood: string, phone: string]> = [
  ['Rahima Begum', 54, 'F', 'B+', '01911000001'],
  ['Abdul Karim', 61, 'M', 'O+', '01911000002'],
  ['Fatema Khatun', 33, 'F', 'A+', '01911000003'],
  ['Md. Jahangir Alam', 47, 'M', 'AB+', '01911000004'],
  ['Nusrat Jahan', 27, 'F', 'O-', '01911000005'],
  ['Shafiul Azam', 39, 'M', 'B-', '01911000006'],
  ['Salma Akter', 44, 'F', 'A-', '01911000007'],
  ['Rafiqul Islam', 68, 'M', 'O+', '01911000008'],
  ['Taslima Nasrin', 51, 'F', 'B+', '01911000009'],
  ['Mohammad Abdur Rahman', 58, 'M', 'A+', '01911000010'],
  ['Md. Abdur Rahaman', 58, 'M', 'A+', '01911000010'],
  ['Sumaiya Islam', 8, 'F', 'O+', '01911000012'],
];
const P: string[] = [];
await section('patients', async () => {
  let n = 2000;
  for (const [name, age, sex, blood, phone] of PEOPLE) {
    const id = `P-${++n}`;
    await prisma.patient.upsert({
      where: { id },
      create: { id, organizationId: O, name, ...nameKeyFields(name), init: name.replace(/^(Md\.|Mohammad)\s+/, '').slice(0, 2).toUpperCase(), age, sex, blood, phone, conditions: age > 50 ? ['Type 2 diabetes', 'Hypertension'] : [], allergies: sex === 'F' && age > 40 ? ['Penicillin'] : [] },
      update: {},
    });
    P.push(id);
  }
});
const seeded = await prisma.patient.findFirstOrThrow({ where: { organizationId: O, phone: '01710000005' } });
const allPatients = [seeded.id, ...P];
const pick = (i: number) => allPatients[i % allPatients.length]!;

/* ── Front desk: appointments, the queue, messages ───────────────────────── */
await section('appointments and queue', async () => {
  for (let i = 0; i < 10; i++) {
    const d = doctors[i % doctors.length]!;
    await prisma.appointment.create({ data: { patientId: pick(i), doctorId: d.id, chamberId: chamber.id, slotAt: today(9 + Math.floor(i / 2), (i % 2) * 30), status: (i < 3 ? 'completed' : 'confirmed') as never } });
    await prisma.appointment.create({ data: { patientId: pick(i + 3), doctorId: d.id, chamberId: chamber.id, slotAt: ahead(1 + (i % 5), i % 6), status: (i % 4 === 0 ? 'pending' : 'confirmed') as never } });
  }
  await prisma.queueEntry.deleteMany({ where: { chamberId: chamber.id } });
  const states = ['completed', 'completed', 'in_progress', 'waiting', 'waiting', 'waiting', 'arrived'] as const;
  for (let i = 0; i < states.length; i++) {
    // meta is the line under the name, as services/queue.ts writes it; the complaint has its own column.
    const pt = await prisma.patient.findUniqueOrThrow({ where: { id: pick(i) }, select: { age: true, sex: true, blood: true } });
    await prisma.queueEntry.create({ data: { chamberId: chamber.id, patientId: pick(i), token: `A-${String(i + 1).padStart(2, '0')}`, meta: `${pt.age}${pt.sex} · ${pt.blood}`, initialDiagnosis: ['Fever', 'Follow-up', 'Chest pain', 'Diabetes review', 'Cough', 'Back pain', 'Headache'][i], status: states[i] as never } });
  }
  for (let i = 0; i < 3; i++) await prisma.appointmentRequest.create({ data: { patientId: pick(i + 5), doctorId: doctor.id, chamberId: chamber.id, preferredSlot: ahead(2, i) } as never });
});

await section('messages and notifications', async () => {
  for (const [i, body] of ['Can I take the tablet after food?', 'My sugar reading this morning was 9.2', 'Thank you doctor, feeling better'].entries()) {
    await prisma.directMessage.create({ data: { organizationId: O, patientId: pick(i), senderUserId: admin.id, senderRole: 'patient', senderName: 'Patient', body } });
  }
  for (const u of [admin.id, doctorUser.id, deskUser.id]) {
    await prisma.notification.createMany({ data: [
      { userId: u, cat: 'lab', text: 'Lab report ready: CBC for Rahima Begum' },
      { userId: u, cat: 'ward', text: 'NEWS2 7 (high) on ICU, bed ICU-2' },
      { userId: u, cat: 'blood', text: 'Red cell fridge A read 8.5 °C: 2 unit(s) on hold' },
      { userId: u, cat: 'appt', text: 'Appointment confirmed for tomorrow 10:00' },
    ] });
  }
});

/* ── Prescriptions ───────────────────────────────────────────────────────── */
const rxIds: string[] = [];
await section('prescriptions', async () => {
  const meds = [['Napa 500 mg', 'Paracetamol', '1+1+1'], ['Seclo 20 mg', 'Omeprazole', '1+0+1'], ['Comet 500 mg', 'Metformin', '1+0+1'], ['Osartil 50 mg', 'Losartan', '1+0+0'], ['Azithrocin 500 mg', 'Azithromycin', '1+0+0']];
  for (let i = 0; i < 8; i++) {
    const rx = await prisma.prescription.create({
      data: {
        patientId: pick(i), doctorId: doctors[i % doctors.length]!.id, chamberId: chamber.id, status: 'issued' as never, issuedAt: ago(i, i), dx: ['Viral fever', 'GERD', 'Type 2 diabetes', 'Hypertension', 'URTI', 'Low back pain', 'Migraine', 'Anaemia'][i],
        advice: ['Drink plenty of water', 'Return if fever persists beyond 3 days'], shareToken: `demo-rx-${i}-${now}`,
        lines: { create: meds.slice(0, 2 + (i % 3)).map(([name, generic, dose]) => ({ name: name!, generic, dose: dose!, timing: 'After meal', duration: `${5 + i} days` })) },
      } as never,
    });
    rxIds.push(rx.id);
    await prisma.historyEvent.create({ data: { patientId: pick(i), type: 'prescription', cat: 'rx', eventDate: ago(i), summary: `Prescription issued by ${doctors[i % doctors.length]!.user.name}` } as never });
  }
});

/* ── Laboratory ──────────────────────────────────────────────────────────── */
await section('laboratory', async () => {
  const tests = [['CBC', 'Complete blood count', ''], ['HB', 'Haemoglobin', 'g/dL'], ['FBS', 'Fasting blood sugar', 'mmol/L'], ['CREA', 'Serum creatinine', 'mg/dL'], ['TSH', 'TSH', 'mIU/L'], ['LIPID', 'Lipid profile', '']];
  const testIds: Record<string, string> = {};
  for (const [code, name, unit] of tests) {
    const t = await prisma.labTest.upsert({ where: { organizationId_code: { organizationId: O, code: code! } }, create: { organizationId: O, code: code!, name: name!, unit: unit || null, priceBdt: 400 } as never, update: {} });
    testIds[code!] = t.id;
  }
  const flow: Array<[string, boolean, boolean]> = [['requested', false, false], ['requested', false, false], ['sample_collected', false, false], ['sample_collected', true, false], ['completed', true, true], ['completed', true, true], ['completed', true, true]];
  for (let i = 0; i < flow.length; i++) {
    const [status, results, done] = flow[i]!;
    const order = await prisma.labOrder.create({ data: { organizationId: O, patientId: pick(i), orderedById: doctorUser.id, tests: ['Haemoglobin', 'Fasting blood sugar', 'Serum creatinine'], status, createdAt: ago(0, 8 - i), ...(done && { verifiedAt: ago(0, 1), verifiedById: staff['01720000006'], deliveredAt: ago(0, 1) }) } as never });
    if (results) {
      for (const [analyte, value, unit, flag] of [['Haemoglobin', i % 2 ? '9.8' : '13.4', 'g/dL', i % 2 ? 'low' : null], ['Fasting blood sugar', i % 3 ? '5.6' : '9.1', 'mmol/L', i % 3 ? null : 'high'], ['Serum creatinine', '1.0', 'mg/dL', null]] as const) {
        await prisma.labResult.create({ data: { orderId: order.id, analyte, value, numeric: Number(value), unit, abnormal: flag, refText: analyte === 'Haemoglobin' ? '12.0 - 16.0' : analyte === 'Fasting blood sugar' ? '3.9 - 6.1' : '0.6 - 1.2', ...(done && { verifiedAt: ago(0, 1), verifiedById: staff['01720000006'] }) } as never });
      }
    }
  }
  const lot = await prisma.labQcLot.create({ data: { organizationId: O, testId: testIds.HB!, level: 2, lotNo: 'QC-HB-2611', mean: 12.5, sd: 0.3, createdById: admin.id } as never });
  const values = [12.4, 12.6, 12.5, 12.9, 12.3, 12.7, 13.2, 12.5, 12.4, 13.5];
  for (let i = 0; i < values.length; i++) {
    const z = (values[i]! - 12.5) / 0.3;
    await prisma.labQcRun.create({ data: { organizationId: O, lotId: lot.id, value: values[i]!, z, verdict: Math.abs(z) > 3 ? 'reject' : Math.abs(z) > 2 ? 'warning' : 'accept', rule: Math.abs(z) > 3 ? '1-3s' : Math.abs(z) > 2 ? '1-2s' : null, recordedById: staff['01720000005']!, recordedByName: 'Tahmina Akter', createdAt: ago(values.length - i) } as never });
  }
});

/* ── Radiology ───────────────────────────────────────────────────────────── */
await section('radiology', async () => {
  const studies: Array<[string, string, string]> = [['xray', 'Chest X-ray PA view', 'ordered'], ['ultrasound', 'USG whole abdomen', 'ordered'], ['ct', 'CT brain (plain)', 'performed'], ['mri', 'MRI lumbar spine', 'reported'], ['xray', 'X-ray left knee AP/lateral', 'reported']];
  for (let i = 0; i < studies.length; i++) {
    const [modality, studyName, status] = studies[i]!;
    await prisma.imagingOrder.create({ data: { organizationId: O, patientId: pick(i + 1), modality, studyName, status, priority: i === 2 ? 'urgent' : 'routine', orderedById: doctorUser.id, orderedByName: doctorUser.name ?? 'Doctor', ...(status === 'reported' && { findings: 'No acute abnormality. Mild degenerative change.', impression: 'Within normal limits for age.', reportedAt: ago(0, 3), reportedById: doctorUser.id, reportedByName: doctorUser.name }) } as never });
  }
});

/* ── Stores, pharmacy, purchasing ────────────────────────────────────────── */
const items: Record<string, string> = {};
await section('inventory and pharmacy', async () => {
  const stock: Array<[string, string, number, number, number]> = [['Napa 500 mg', 'tab', 480, 2, 400], ['Seclo 20 mg', 'cap', 220, 5, 300], ['Comet 500 mg', 'tab', 35, 3, 100], ['Normal saline 500 ml', 'bag', 60, 85, 40], ['Surgical gloves (pair)', 'pair', 300, 18, 100], ['IV cannula 20G', 'pcs', 14, 45, 50], ['Syringe 5 ml', 'pcs', 900, 6, 200], ['Fuse 5A (spare part)', 'pcs', 12, 40, 5], ['Suction tubing', 'pcs', 25, 120, 10]];
  for (const [name, unit, quantity, cost, reorder] of stock) {
    const it = await prisma.inventoryItem.create({ data: { organizationId: O, name, unit, quantity, reorderAt: reorder } as never });
    items[name] = it.id;
    const b = await prisma.stockBatch.create({ data: { organizationId: O, itemId: it.id, batchNo: `B${2611}${String(Object.keys(items).length).padStart(2, '0')}`, quantity, receivedQty: quantity, unitCostBdt: cost, expiresAt: ahead(name.startsWith('Comet') ? 20 : 300) } as never });
    await prisma.stockMovement.create({ data: { organizationId: O, itemId: it.id, batchId: b.id, delta: quantity, balanceAfter: quantity, reason: 'receive', note: 'Opening stock' } as never });
  }
  for (let i = 0; i < Math.min(4, rxIds.length); i++) {
    await prisma.pharmacyOrder.create({ data: { organizationId: O, patientId: pick(i), prescriptionId: rxIds[i]!, status: i === 0 ? 'dispensed' : 'pending' } as never });
  }
});

await section('purchasing', async () => {
  const sup = await Promise.all(['Square Pharmaceuticals', 'Beximco Pharma', 'JMI Syringes & Medical Devices'].map((name) => prisma.supplier.create({ data: { organizationId: O, name, phone: '0298000000', contactPerson: 'Sales desk' } as never })));
  const line = (name: string, quantity: number, unitCostBdt: number) => ({ itemId: items[name]!, quantity, unitCostBdt });
  await prisma.purchaseOrder.create({ data: { organizationId: O, supplierId: sup[0]!.id, status: 'issued', totalBdt: 2600, createdById: admin.id, createdByName: A.name, lines: { create: [line('Napa 500 mg', 1000, 2), line('Seclo 20 mg', 120, 5)] } } as never });
  await prisma.purchaseOrder.create({ data: { organizationId: O, supplierId: sup[2]!.id, status: 'draft', totalBdt: 5250, createdById: admin.id, createdByName: A.name, lines: { create: [line('IV cannula 20G', 100, 45), line('Syringe 5 ml', 125, 6)] } } as never });
});

/* ── Billing and the books ───────────────────────────────────────────────── */
await section('billing', async () => {
  const services = [['CONS', 'Consultation', 800], ['CBC', 'CBC', 400], ['XRAY', 'Chest X-ray', 600], ['BED', 'Bed charge (per day)', 1500]] as const;
  for (const [code, name, priceBdt] of services) await prisma.serviceItem.upsert({ where: { organizationId_code: { organizationId: O, code } }, create: { organizationId: O, code, name, priceBdt } as never, update: {} });
  const bills: Array<[number, number]> = [[1200, 1200], [1800, 1800], [2400, 1000], [800, 0], [5600, 5600], [3200, 0], [1400, 1400], [900, 900]];
  for (let i = 0; i < bills.length; i++) {
    const [total, paid] = bills[i]!;
    const inv = await prisma.invoice.create({
      data: { organizationId: O, patientId: pick(i), number: `INV-2611-${String(i + 1).padStart(4, '0')}`, status: paid >= total ? 'paid' : paid > 0 ? 'partly_paid' : 'issued', subtotalBdt: total, totalBdt: total, paidBdt: paid, createdAt: ago(i % 4, i),
        lines: { create: [{ description: 'Consultation', qty: 1, amountBdt: 800 }, ...(total > 800 ? [{ description: 'Investigations', qty: 1, amountBdt: total - 800 }] : [])] } } as never,
    });
    if (paid) await prisma.invoicePayment.create({ data: { invoiceId: inv.id, amountBdt: paid, method: i % 2 ? 'bkash' : 'cash' } as never });
  }
});

await section('general ledger', async () => {
  await ensureChart(O);
  const acc = Object.fromEntries((await prisma.ledgerAccount.findMany({ where: { organizationId: O } })).map((a) => [a.code, a.id]));
  const entry = (memo: string, d: Date, dr: string, cr: string, amount: number) =>
    prisma.journalEntry.create({ data: { organizationId: O, entryDate: dateOnly(d), memo, source: 'manual', postedById: admin.id, postedByName: A.name, lines: { create: [{ accountId: acc[dr]!, debitBdt: amount }, { accountId: acc[cr]!, creditBdt: amount }] } } as never });
  const codes = Object.keys(acc);
  const cash = codes.includes('1000') ? '1000' : codes[0]!;
  const income = codes.find((c) => c.startsWith('4')) ?? codes[1]!;
  const expense = codes.find((c) => c.startsWith('5')) ?? codes[2]!;
  await entry('Consultation fees for the day', ago(3), cash, income, 42_000);
  await entry('Laboratory income', ago(2), cash, income, 28_500);
  await entry('Salaries for October', ago(10), expense, cash, 185_000);
  await entry('Electricity bill', ago(6), expense, cash, 14_200);
});

/* ── People and payroll ──────────────────────────────────────────────────── */
await section('HR and payroll', async () => {
  const team: Array<[string, string, number]> = [['Farhana Yasmin', 'Receptionist', 18_000], ['Kamrul Hasan', 'Cashier', 20_000], ['Nasrin Sultana', 'Staff Nurse', 28_000], ['Shafiqul Islam', 'Pharmacist', 32_000], ['Tahmina Akter', 'Lab Technologist', 30_000], ['Jahangir Alam', 'Biomedical Engineer', 45_000]];
  const emps = [];
  for (const [name, designation, basicBdt] of team) emps.push(await prisma.employee.create({ data: { organizationId: O, name, designation, joinedAt: new Date(Date.UTC(2021, 2, 1)), basicBdt, allowancesBdt: Math.round(basicBdt * 0.4) } as never }));
  const period = `${new Date().getFullYear()}-${String(new Date().getMonth()).padStart(2, '0') || '01'}`.replace(/-00$/, '-12');
  const run = await prisma.payrollRun.create({ data: { organizationId: O, period: period.endsWith('-12') && new Date().getMonth() === 0 ? `${new Date().getFullYear() - 1}-12` : period, status: 'draft', preparedById: admin.id, preparedByName: A.name } as never });
  let gross = 0;
  for (const e of emps) {
    const g = e.basicBdt + Math.round(e.basicBdt * 0.4);
    gross += g;
    await prisma.payslip.create({ data: { runId: run.id, employeeId: e.id, basicBdt: e.basicBdt, allowancesBdt: g - e.basicBdt, grossBdt: g, daysInMonth: 30, unpaidDays: 0, deductionBdt: 0, netBdt: g } as never });
  }
  await prisma.payrollRun.update({ where: { id: run.id }, data: { grossBdt: gross, netBdt: gross } as never });
  await prisma.employeeLoan.create({ data: { organizationId: O, employeeId: emps[2]!.id, principalBdt: 30_000, instalmentBdt: 5_000, reason: "Daughter's school admission", requestedById: staff['01720000009'] ?? admin.id, requestedByName: 'Mahfuza Khatun' } as never });
  await prisma.leaveRequest.create({ data: { organizationId: O, employeeId: emps[0]!.id, kind: 'casual', fromDate: dateOnly(ahead(3)), toDate: dateOnly(ahead(4)), days: 2, reason: 'Family event', requestedById: staff['01720000009'] ?? admin.id } as never });
  for (let d = 0; d < 5; d++) for (const [i, e] of emps.entries()) {
    await prisma.shiftRoster.create({ data: { organizationId: O, employeeId: e.id, date: dateOnly(ahead(d)), shift: ['morning', 'evening', 'night'][(i + d) % 3]!, createdById: admin.id } as never });
    if (d < 3) await prisma.attendanceRecord.create({ data: { organizationId: O, employeeId: e.id, date: dateOnly(ago(d + 1)), status: i === 1 && d === 0 ? 'absent' : 'present', recordedById: admin.id } as never });
  }
});

/* ── Wards, admissions, critical care ────────────────────────────────────── */
const admissions: string[] = [];
await section('wards and critical care', async () => {
  const wards = await Promise.all([['General Ward', 'general', 6], ['ICU', 'icu', 4], ['Cabin Block', 'cabin', 4]].map(async ([name, kind, n]) => {
    const w = await prisma.ward.create({ data: { organizationId: O, name: name as string, kind: kind as string } as never });
    const beds = [];
    for (let i = 1; i <= (n as number); i++) beds.push(await prisma.bed.create({ data: { organizationId: O, wardId: w.id, label: `${(name as string).split(' ')[0]!.toUpperCase().slice(0, 3)}-${i}`, status: 'free' } as never }));
    return { w, beds };
  }));
  const place: Array<[number, number, number]> = [[0, 0, 1], [0, 1, 3], [1, 0, 7], [1, 1, 8], [2, 0, 4]];
  for (const [wi, bi, pi] of place) {
    const { w, beds } = wards[wi]!;
    const a = await prisma.admission.create({ data: { organizationId: O, patientId: pick(pi), wardId: w.id, bedId: beds[bi]!.id, admittingDoctorId: doctor.id, reason: ['Pneumonia', 'Post-operative care', 'Septic shock', 'Acute MI', 'Observation'][admissions.length], admittedAt: ago(admissions.length + 1) } as never });
    await prisma.bed.update({ where: { id: beds[bi]!.id }, data: { status: 'occupied' } });
    admissions.push(a.id);
  }
  const sets: Array<[number, number, number, boolean, number, number, number, number]> = [[2, 26, 90, true, 88, 128, 39.1, 10], [2, 22, 93, true, 100, 112, 38.4, 7], [3, 18, 96, false, 118, 88, 37.2, 2], [3, 20, 95, false, 110, 96, 37.8, 4], [0, 16, 98, false, 124, 76, 36.9, 0]];
  for (const [ai, rr, spo2, o2, sbp, hr, temp, news2] of sets) {
    const adm = await prisma.admission.findUniqueOrThrow({ where: { id: admissions[ai]! } });
    await prisma.observation.create({ data: { organizationId: O, admissionId: adm.id, patientId: adm.patientId, respiratoryRate: rr, spo2, onOxygen: o2, systolicBp: sbp, heartRate: hr, consciousness: 'A', temperature: temp, news2, redFlag: news2 >= 7, recordedById: staff['01720000003'] ?? admin.id, recordedByName: 'Nasrin Sultana', recordedAt: ago(0, news2 >= 7 ? 1 : 3) } as never });
  }
});

/* ── Operation theatre ───────────────────────────────────────────────────── */
await section('operation theatre', async () => {
  const ot = await prisma.theatre.create({ data: { organizationId: O, name: 'OT-1 (General)' } as never });
  const ot2 = await prisma.theatre.create({ data: { organizationId: O, name: 'OT-2 (Orthopaedic)' } as never });
  const cases: Array<[string, string, number, number, string]> = [['Laparoscopic cholecystectomy', ot.id, 9, 2, 'scheduled'], ['Appendicectomy', ot.id, 12, 1, 'scheduled'], ['Total knee replacement (left)', ot2.id, 10, 3, 'scheduled'], ['Inguinal hernia repair', ot.id, 15, 1, 'scheduled']];
  for (let i = 0; i < cases.length; i++) {
    const [procedure, theatreId, hour, len, status] = cases[i]!;
    await prisma.surgeryCase.create({ data: { organizationId: O, theatreId, patientId: pick(i + 2), procedure, surgeonName: doctors[i % doctors.length]!.user.name ?? 'Surgeon', scheduledStart: today(hour), scheduledEnd: today(hour + len), status, bookedById: admin.id } as never });
  }
});

/* ── Blood bank ──────────────────────────────────────────────────────────── */
await section('blood bank', async () => {
  const red = await prisma.bloodFridge.create({ data: { organizationId: O, name: 'Red cell fridge A', kind: 'red_cells', location: 'Blood bank' } });
  const plt = await prisma.bloodFridge.create({ data: { organizationId: O, name: 'Platelet agitator', kind: 'platelets', location: 'Blood bank' } });
  const frz = await prisma.bloodFridge.create({ data: { organizationId: O, name: 'Plasma freezer', kind: 'plasma', location: 'Blood bank' } });
  const clean = { hiv: 'negative', hbsag: 'negative', hcv: 'negative', syphilis: 'negative', malaria: 'negative' };
  const units: Array<[string, string, string, string | null, string]> = [['O+', 'packed_red_cells', 'available', red.id, 'BB-2611-01'], ['A+', 'packed_red_cells', 'available', red.id, 'BB-2611-02'], ['B+', 'packed_red_cells', 'available', red.id, 'BB-2611-03'], ['O-', 'packed_red_cells', 'available', red.id, 'BB-2611-04'], ['A+', 'platelets', 'available', plt.id, 'BB-2611-05'], ['AB+', 'plasma', 'available', frz.id, 'BB-2611-06'], ['B+', 'whole_blood', 'quarantine', red.id, 'BB-2611-07'], ['O+', 'whole_blood', 'available', red.id, 'BB-2611-08']];
  const ids: string[] = [];
  for (const [bloodGroup, component, status, fridgeId, unitNo] of units) {
    const u = await prisma.bloodUnit.create({ data: { organizationId: O, unitNo, bloodGroup, component, volumeMl: component === 'whole_blood' ? 450 : 250, collectedAt: ago(1), expiresAt: ahead(component === 'platelets' ? 4 : 30), status, fridgeId, receivedById: admin.id, ...(status !== 'quarantine' && { screening: clean, screenedAt: ago(1), screenedByName: 'Tahmina Akter' }) } as never });
    ids.push(u.id);
  }
  for (const [i, c] of [4.1, 3.8, 4.4, 4.0].entries()) await prisma.bloodFridgeReading.create({ data: { organizationId: O, fridgeId: red.id, celsius: c, inRange: true, readAt: ago(0, 12 - i * 3), recordedById: admin.id, recordedByName: 'Sharmin Akter' } });
  await prisma.bloodFridgeReading.create({ data: { organizationId: O, fridgeId: plt.id, celsius: 22.1, inRange: true, readAt: ago(0, 2), recordedById: admin.id, recordedByName: 'Sharmin Akter' } });
  const warm = await prisma.bloodFridgeReading.create({ data: { organizationId: O, fridgeId: frz.id, celsius: -18, inRange: false, readAt: ago(0, 1), note: 'Defrost cycle ran long; door seal checked', recordedById: admin.id, recordedByName: 'Sharmin Akter' } });
  await prisma.bloodColdChainHold.create({ data: { organizationId: O, unitId: ids[5]!, readingId: warm.id } });
  for (const [name, bloodGroup] of [['Tanvir Ahmed', 'O+'], ['Sabrina Haque', 'A+'], ['Imran Hossain', 'B+']] as const) await prisma.bloodDonor.create({ data: { organizationId: O, name, mobile: `0181200000${bloodGroup.length}${name.length % 10}`, bloodGroup } as never });
});

/* ── Equipment, work orders, incidents ───────────────────────────────────── */
await section('equipment and incidents', async () => {
  const eq = await Promise.all([['Autoclave A-2', 'Sterilisation', 'CSSD', 'in_service'], ['Patient monitor M-4', 'Monitoring', 'ICU', 'in_service'], ['X-ray machine (digital)', 'Imaging', 'Radiology', 'in_service'], ['Ventilator V-1', 'Life support', 'ICU', 'under_maintenance'], ['Biochemistry analyser', 'Laboratory', 'Lab', 'in_service']].map(([name, category, location, status], i) =>
    prisma.equipment.create({ data: { organizationId: O, name: name!, category, location, status, serviceIntervalDays: 90, nextServiceDue: i === 0 ? ago(5) : ahead(20 + i * 10), lastServiceAt: ago(80) } as never })));
  await prisma.equipmentServiceRecord.create({ data: { organizationId: O, equipmentId: eq[3]!.id, kind: 'fault', notes: 'Low pressure alarm keeps sounding', performedAt: ago(1) } as never });
  await prisma.equipmentServiceRecord.create({ data: { organizationId: O, equipmentId: eq[1]!.id, kind: 'preventive', performedBy: 'Jahangir Alam', costBdt: 1500, performedAt: ago(30) } as never });
  await prisma.equipmentContract.create({ data: { organizationId: O, equipmentId: eq[2]!.id, kind: 'amc', vendor: 'Medi Services Ltd', startsOn: dateOnly(ago(200)), endsOn: dateOnly(ahead(165)), costBdt: 120_000, coversParts: true, createdById: admin.id } });
  await prisma.equipmentContract.create({ data: { organizationId: O, equipmentId: eq[4]!.id, kind: 'calibration', vendor: 'Precision Calibration BD', startsOn: dateOnly(ago(340)), endsOn: dateOnly(ahead(21)), costBdt: 35_000, createdById: admin.id } });
  const wo: Array<[string, string, string, string]> = [['Oxygen outlet hissing', 'ICU bed 3', 'urgent', 'reported'], ['Leaking tap', 'Ward 2 sluice', 'normal', 'assigned'], ['AC not cooling', 'OT-1', 'urgent', 'in_progress'], ['Broken door closer', 'Lab entrance', 'low', 'reported']];
  for (const [title, location, priority, status] of wo) await prisma.workOrder.create({ data: { organizationId: O, title, location, description: `${title} — reported on the morning round`, priority, status, reportedById: admin.id, reportedByName: 'Nasrin Sultana', ...(status !== 'reported' && { assignedToName: 'Jahangir Alam' }) } });
  await prisma.incident.create({ data: { organizationId: O, kind: 'fall', occurredAt: ago(1, 4), location: 'General Ward, bed GEN-2', narrative: 'Patient slipped getting out of bed at night; no injury found. Bed rail was down.', reportedById: staff['01720000003'] ?? admin.id, reportedByName: 'Nasrin Sultana' } });
  await prisma.incident.create({ data: { organizationId: O, kind: 'medication', occurredAt: ago(3), location: 'Pharmacy', narrative: 'Wrong strength picked for dispensing; caught at the counter check before it reached the patient.', reportedById: staff['01720000004'] ?? admin.id, reportedByName: 'Shafiqul Islam', status: 'reviewed', harm: 'none', findings: 'Look-alike packs shelved side by side.', actions: 'Shelves relabelled; second check kept.', reviewedById: staff['01720000013'] ?? admin.id, reviewedByName: 'Dr. Laila Arjumand', reviewedAt: ago(2) } });
});

/* ── Vaccines, notes, audit, outbox ──────────────────────────────────────── */
await section('vaccines, notes, audit, outbox', async () => {
  for (const [vaccine, due] of [['Pentavalent (dose 2)', 3], ['MR (dose 1)', 20], ['OPV (dose 3)', -2]] as const) await prisma.vaccinationRecord.create({ data: { organizationId: O, patientId: P[11] ?? pick(0), childName: 'Sumaiya Islam', vaccine, dueAt: ahead(due) } as never });
  await prisma.clinicalNote.create({ data: { organizationId: O, patientId: pick(3), kind: 'progress', body: 'Day 2: afebrile, tolerating orally, chest clearer. Continue antibiotics.', status: 'signed', signedAt: ago(0, 5), authorId: doctorUser.id, authorName: doctorUser.name ?? 'Doctor' } as never });
  for (const [action, detail] of [['invoice.paid', 'INV-2611-0001 paid ৳1,200 in cash'], ['patient.merged', 'P-2011 merged into P-2010: same person'], ['role.granted', 'Cashier granted to Kamrul Hasan'], ['lab.report.released', 'CBC released for Rahima Begum'], ['blood.unit.issued', 'BB-2611-01 released for transfusion']] as const) {
    await prisma.auditLog.create({ data: { organizationId: O, actorId: admin.id, actorName: A.name, actorRole: 'admin', action, detail } as never });
  }
  await prisma.notificationOutbox.createMany({ data: [
    { organizationId: O, eventKey: `appt-reminder:demo-1`, channel: 'sms', recipient: '01911000001', body: 'Appointment reminder', status: 'sent', attempts: 1, sentAt: ago(0, 2), outcome: 'sent' },
    { organizationId: O, eventKey: `rx-sms:demo-2`, channel: 'sms', recipient: '01911000002', body: 'Your prescription', status: 'sent', attempts: 1, sentAt: ago(0, 3), outcome: 'sent' },
    { organizationId: O, eventKey: `medicine:demo-3`, channel: 'sms', recipient: '01911000003', body: 'Medicine reminder', status: 'pending', attempts: 2, nextAttemptAt: ahead(0, 1), lastError: 'SMS gateway timeout' },
    { organizationId: O, eventKey: `appt-reminder:demo-4`, channel: 'sms', recipient: '01911000004', body: 'Appointment reminder', status: 'parked', attempts: 5, lastError: 'SMS gateway failed: 502' },
  ] });
});

console.log(failures.length ? `\n${failures.length} section(s) failed: ${failures.join(', ')}` : '\nDemo data ready.');
console.log('Logins (password demo1234): owner 01710000001 · admin 01710000003 · doctor 01711042309 · desk 01816552091 · patient 01710000005 · platform 01701077793');
for (const [phone, name] of STAFF) console.log(`  ${phone}  ${name}`);
await prisma.$disconnect();
process.exit(failures.length ? 1 : 0);
