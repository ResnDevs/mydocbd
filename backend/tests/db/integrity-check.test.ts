import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { findViolations, rules } from '../../scripts/check-integrity.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production. (The checker under test is read-only; this test
 * plants the data it should find.)
 *
 * scripts/check-integrity.ts is meant to be run against production, where a
 * rule that silently matches nothing would read as a clean bill of health. So
 * every rule is shown to find a planted violation, and to find nothing in an
 * organisation that has none.
 */
const prisma = new PrismaClient();
const stamp = `${Date.now()}`;
let dirty: string;
let clean: string;

async function clinic(label: string) {
  const org = await prisma.organization.create({ data: { slug: `integ-${label}-${stamp}`, name: `Integrity ${label}`, timezone: 'Asia/Dhaka' } });
  const doctorUser = await prisma.user.create({ data: { organizationId: org.id, phone: `0169${stamp.slice(-6)}${label.length}`, role: 'doctor' as never, name: 'Doc' } });
  const doctor = await prisma.doctorProfile.create({ data: { userId: doctorUser.id, spec: 'GP', init: 'D', grad: 'none' } });
  const chamber = await prisma.chamber.create({ data: { organizationId: org.id, doctorId: doctor.id, name: 'Room', city: 'Dhaka', address: 'Road', schedule: 'Daily' } });
  const patient = await prisma.patient.create({ data: { id: `P-INTEG-${label}-${stamp}`, organizationId: org.id, name: 'Pat', init: 'P', age: 50, sex: 'F', blood: 'O+', phone: `0168${stamp.slice(-6)}${label.length}` } });
  const ward = await prisma.ward.create({ data: { organizationId: org.id, name: 'Ward' } });
  return { org: org.id, doctorUser: doctorUser.id, doctor: doctor.id, chamber: chamber.id, patient: patient.id, ward: ward.id };
}

beforeAll(async () => {
  const d = await clinic('dirty');
  dirty = d.org;
  let n = 0;
  const invoice = (data: Record<string, unknown>) =>
    prisma.invoice.create({ data: { organizationId: d.org, patientId: d.patient, number: `INV-INTEG-${stamp}-${++n}`, subtotalBdt: 100, totalBdt: 100, ...data } as never });

  await invoice({ paidBdt: 100, status: 'paid' }); // paid with no payment rows
  const over = await invoice({ paidBdt: 200, status: 'paid' });
  await prisma.invoicePayment.create({ data: { invoiceId: over.id, amountBdt: 200 } });
  const voided = await invoice({ paidBdt: 50, status: 'void', voidedAt: new Date() });
  await prisma.invoicePayment.create({ data: { invoiceId: voided.id, amountBdt: 50 } });
  await invoice({ paidBdt: 0, status: 'paid' }); // nothing paid, filed as paid

  await prisma.bed.create({ data: { organizationId: d.org, wardId: d.ward, label: 'Ghost', status: 'occupied' } });
  const freeBed = await prisma.bed.create({ data: { organizationId: d.org, wardId: d.ward, label: 'Taken', status: 'free' } });
  await prisma.admission.create({ data: { organizationId: d.org, patientId: d.patient, bedId: freeBed.id, wardId: d.ward } });

  const slotAt = new Date(Date.now() + 86_400_000);
  for (let i = 0; i < 2; i++) {
    await prisma.appointment.create({ data: { patientId: d.patient, doctorId: d.doctor, chamberId: d.chamber, slotAt, status: 'confirmed' as never } });
  }
  await prisma.inventoryItem.create({ data: { organizationId: d.org, name: 'Below zero', quantity: -1 } });
  // Counted 5, ledger says 3; and batches holding 9 of a count of 5.
  const drifted = await prisma.inventoryItem.create({ data: { organizationId: d.org, name: 'Drifted', quantity: 5 } });
  await prisma.stockMovement.create({ data: { organizationId: d.org, itemId: drifted.id, delta: 3, balanceAfter: 3, reason: 'opening' } });
  await prisma.stockBatch.create({ data: { organizationId: d.org, itemId: drifted.id, batchNo: 'OVER', quantity: 9, receivedQty: 9 } });
  const order = await prisma.labOrder.create({ data: { organizationId: d.org, patientId: d.patient, orderedById: d.doctorUser, tests: ['Hb'], verifiedAt: new Date() } });
  await prisma.labResult.create({ data: { orderId: order.id, analyte: 'Hb', value: '12' } });
  await prisma.payment.create({ data: { organizationId: d.org, tranId: `CC-INTEG-${stamp}`, amountBdt: 100, status: 'success' } });

  // The same kinds of record, kept consistent.
  const c = await clinic('clean');
  clean = c.org;
  const paid = await prisma.invoice.create({ data: { organizationId: c.org, patientId: c.patient, number: `INV-INTEG-${stamp}-c`, subtotalBdt: 100, totalBdt: 100, paidBdt: 100, status: 'paid' } });
  await prisma.invoicePayment.create({ data: { invoiceId: paid.id, amountBdt: 100 } });
  const bed = await prisma.bed.create({ data: { organizationId: c.org, wardId: c.ward, label: 'In use', status: 'occupied' } });
  await prisma.admission.create({ data: { organizationId: c.org, patientId: c.patient, bedId: bed.id, wardId: c.ward } });
  await prisma.appointment.create({ data: { patientId: c.patient, doctorId: c.doctor, chamberId: c.chamber, slotAt, status: 'confirmed' as never } });
  const stocked = await prisma.inventoryItem.create({ data: { organizationId: c.org, name: 'Stocked', quantity: 4 } });
  await prisma.stockMovement.create({ data: { organizationId: c.org, itemId: stocked.id, delta: 1, balanceAfter: 1, reason: 'opening' } });
  await prisma.stockMovement.create({ data: { organizationId: c.org, itemId: stocked.id, delta: 3, balanceAfter: 4, reason: 'receive' } });
  await prisma.stockBatch.create({ data: { organizationId: c.org, itemId: stocked.id, batchNo: 'FITS', quantity: 3, receivedQty: 3 } });
  const ok = await prisma.labOrder.create({ data: { organizationId: c.org, patientId: c.patient, orderedById: c.doctorUser, tests: ['Hb'], verifiedAt: new Date() } });
  await prisma.labResult.create({ data: { orderId: ok.id, analyte: 'Hb', value: '13', verifiedAt: new Date() } });
  await prisma.payment.create({ data: { organizationId: c.org, tranId: `CC-INTEG-${stamp}-c`, amountBdt: 100, status: 'success', paidAt: new Date() } });

  // The ledger: balanced entries on the clinic's own accounts, all posted before
  // the books were closed over their dates.
  const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);
  const account = (org: string, code: string) => prisma.ledgerAccount.create({ data: { organizationId: org, code, name: code, type: 'asset' } });
  const entry = (org: string, lines: Array<{ accountId: string; debitBdt?: number; creditBdt?: number }>, extra: Record<string, unknown> = {}) =>
    prisma.journalEntry.create({ data: { organizationId: org, entryDate: daysAgo(20), memo: 'Entry', postedById: 'x', postedByName: 'x', lines: { create: lines }, ...extra } });
  const [cA, cB] = [await account(c.org, '1000'), await account(c.org, '1010')];
  await entry(c.org, [{ accountId: cA.id, debitBdt: 100 }, { accountId: cB.id, creditBdt: 100 }], { createdAt: daysAgo(15) });
  await prisma.ledgerPeriod.create({ data: { organizationId: c.org, closedThrough: daysAgo(10), closedById: 'x', closedAt: daysAgo(9) } });

  const [dA, dB] = [await account(d.org, '1000'), await account(d.org, '1010')];
  await entry(d.org, [{ accountId: dA.id, debitBdt: 100 }, { accountId: dB.id, creditBdt: 90 }], { createdAt: daysAgo(15) }); // does not balance
  await entry(d.org, [{ accountId: dA.id, debitBdt: 70 }, { accountId: cA.id, creditBdt: 70 }], { createdAt: daysAgo(15) }); // the other clinic's account
  await prisma.ledgerPeriod.create({ data: { organizationId: d.org, closedThrough: daysAgo(10), closedById: 'x', closedAt: daysAgo(9) } });
  await entry(d.org, [{ accountId: dA.id, debitBdt: 5 }, { accountId: dB.id, creditBdt: 5 }]); // dated before the close, posted today

  // HR: approved payroll posted to the ledger, and attendance kept in the employee's clinic.
  const employee = (org: string) => prisma.employee.create({ data: { organizationId: org, name: 'Emp', designation: 'Nurse', joinedAt: daysAgo(400), basicBdt: 500 } });
  const cE = await employee(c.org);
  const cRun = await prisma.payrollRun.create({ data: { organizationId: c.org, period: '2000-01', status: 'approved', netBdt: 500, preparedById: 'x', preparedByName: 'x' } });
  await entry(c.org, [{ accountId: cA.id, debitBdt: 500 }, { accountId: cB.id, creditBdt: 500 }], { entryDate: new Date(), source: 'payroll', sourceRef: cRun.id });
  await prisma.attendanceRecord.create({ data: { organizationId: c.org, employeeId: cE.id, date: daysAgo(3), status: 'present', recordedById: 'x' } });

  await prisma.payrollRun.create({ data: { organizationId: d.org, period: '2000-01', status: 'approved', netBdt: 500, preparedById: 'x', preparedByName: 'x' } }); // never posted
  await prisma.attendanceRecord.create({ data: { organizationId: d.org, employeeId: cE.id, date: daysAgo(4), status: 'absent', recordedById: 'x' } }); // the other clinic's employee

  // Blood: an issued unit screened clean and crossmatched for its patient.
  const clean5 = { hiv: 'negative', hbsag: 'negative', hcv: 'negative', syphilis: 'negative', malaria: 'negative' };
  const unit = (org: string, unitNo: string, screening?: object) =>
    prisma.bloodUnit.create({
      data: { organizationId: org, unitNo, bloodGroup: 'O-', component: 'packed_red_cells', volumeMl: 300, collectedAt: daysAgo(2), expiresAt: daysAgo(-20), status: 'issued', receivedById: 'x', ...(screening && { screening }) },
    });
  const cUnit = await unit(c.org, 'C-1', clean5);
  const cMatch = await prisma.bloodCrossmatch.create({ data: { organizationId: c.org, unitId: cUnit.id, patientId: c.patient, result: 'compatible', testedById: 'x', testedByName: 'x' } });
  await prisma.bloodIssue.create({ data: { organizationId: c.org, unitId: cUnit.id, patientId: c.patient, crossmatchId: cMatch.id, issuedById: 'y', issuedByName: 'y' } });

  const dUnit = await unit(d.org, 'D-1'); // never screened, never crossmatched
  await prisma.bloodIssue.create({ data: { organizationId: d.org, unitId: dUnit.id, patientId: d.patient, crossmatchId: 'none', issuedById: 'y', issuedByName: 'y' } });
  await prisma.bloodCrossmatch.create({ data: { organizationId: d.org, unitId: dUnit.id, patientId: c.patient, result: 'incompatible', testedById: 'x', testedByName: 'x' } }); // the other clinic's patient
});

afterAll(async () => {
  for (const id of [dirty, clean]) if (id) await deleteOrganization(id);
  await prisma.$disconnect();
});

describe('the read-only integrity checker', () => {
  it('reports every rule against planted violations', async () => {
    const found = new Set((await findViolations(prisma, dirty)).map((v) => v.rule));
    for (const r of rules(prisma)) expect(found.has(r.rule), r.rule).toBe(true);
  });

  it('reports nothing for an organisation that keeps every rule', async () => {
    expect(await findViolations(prisma, clean)).toEqual([]);
  });
});
