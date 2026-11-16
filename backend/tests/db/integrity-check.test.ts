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
  const entry = (org: string, lines: Array<{ accountId: string; debitBdt?: number; creditBdt?: number; costCentreId?: string }>, extra: Record<string, unknown> = {}) =>
    prisma.journalEntry.create({ data: { organizationId: org, entryDate: daysAgo(20), memo: 'Entry', postedById: 'x', postedByName: 'x', lines: { create: lines }, ...extra } });
  const [cA, cB] = [await account(c.org, '1000'), await account(c.org, '1010')];
  await entry(c.org, [{ accountId: cA.id, debitBdt: 100 }, { accountId: cB.id, creditBdt: 100 }], { createdAt: daysAgo(15) });
  await prisma.ledgerPeriod.create({ data: { organizationId: c.org, closedThrough: daysAgo(10), closedById: 'x', closedAt: daysAgo(9) } });

  const [dA, dB] = [await account(d.org, '1000'), await account(d.org, '1010')];
  await entry(d.org, [{ accountId: dA.id, debitBdt: 100 }, { accountId: dB.id, creditBdt: 90 }], { createdAt: daysAgo(15) }); // does not balance
  await entry(d.org, [{ accountId: dA.id, debitBdt: 70 }, { accountId: cA.id, creditBdt: 70 }], { createdAt: daysAgo(15) }); // the other clinic's account
  await prisma.ledgerPeriod.create({ data: { organizationId: d.org, closedThrough: daysAgo(10), closedById: 'x', closedAt: daysAgo(9) } });
  await entry(d.org, [{ accountId: dA.id, debitBdt: 5 }, { accountId: dB.id, creditBdt: 5 }]); // dated before the close, posted today

  // A cost centre on an income line of its own clinic, and a statement line matched to a book line that agrees.
  const cInc = await prisma.ledgerAccount.create({ data: { organizationId: c.org, code: '4000', name: 'Income', type: 'income' } });
  const cCentre = await prisma.costCentre.create({ data: { organizationId: c.org, code: 'OPD', name: 'Outpatients' } });
  const cTagged = await entry(c.org, [{ accountId: cA.id, debitBdt: 30 }, { accountId: cInc.id, creditBdt: 30, costCentreId: cCentre.id }], { entryDate: new Date() });
  const cBankLine = await prisma.journalLine.findFirstOrThrow({ where: { entryId: cTagged.id, accountId: cA.id } });
  await prisma.bankStatementLine.create({ data: { organizationId: c.org, accountId: cA.id, date: new Date(), description: 'Deposit', amountBdt: 30, importedById: 'x', importedByName: 'x', matchedLineId: cBankLine.id } });
  const dTagged = await entry(d.org, [{ accountId: dA.id, debitBdt: 40, costCentreId: cCentre.id }, { accountId: dB.id, creditBdt: 40 }], { entryDate: new Date() }); // another clinic's centre, on an asset line
  const dBankLine = await prisma.journalLine.findFirstOrThrow({ where: { entryId: dTagged.id, accountId: dA.id } });
  await prisma.bankStatementLine.create({ data: { organizationId: d.org, accountId: dA.id, date: new Date(), description: 'Deposit', amountBdt: 41, importedById: 'x', importedByName: 'x', matchedLineId: dBankLine.id } }); // a different amount

  // HR: approved payroll posted to the ledger, and attendance kept in the employee's clinic.
  const employee = (org: string) => prisma.employee.create({ data: { organizationId: org, name: 'Emp', designation: 'Nurse', joinedAt: daysAgo(400), basicBdt: 500 } });
  const cE = await employee(c.org);
  const cRun = await prisma.payrollRun.create({ data: { organizationId: c.org, period: '2000-01', status: 'approved', grossBdt: 500, netBdt: 500, preparedById: 'x', preparedByName: 'x' } });
  await entry(c.org, [{ accountId: cA.id, debitBdt: 500 }, { accountId: cB.id, creditBdt: 500 }], { entryDate: new Date(), source: 'payroll', sourceRef: cRun.id });
  await prisma.attendanceRecord.create({ data: { organizationId: c.org, employeeId: cE.id, date: daysAgo(3), status: 'present', recordedById: 'x' } });

  await prisma.payrollRun.create({ data: { organizationId: d.org, period: '2000-01', status: 'approved', grossBdt: 500, netBdt: 500, preparedById: 'x', preparedByName: 'x' } }); // never posted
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

  // Theatre and observations.
  const hours = (h: number) => new Date(Date.UTC(2032, 0, 1, h));
  const surgery = (org: string, theatreId: string, patientId: string, from: number, to: number, extra: Record<string, unknown> = {}) =>
    prisma.surgeryCase.create({ data: { organizationId: org, theatreId, patientId, procedure: 'Op', surgeonName: 'S', scheduledStart: hours(from), scheduledEnd: hours(to), bookedById: 'x', ...extra } });
  const done = { status: 'completed', signInAt: hours(0), timeOutAt: hours(0), signOutAt: hours(1) };
  const cT = await prisma.theatre.create({ data: { organizationId: c.org, name: 'OT' } });
  await surgery(c.org, cT.id, c.patient, 1, 2);
  await surgery(c.org, cT.id, c.patient, 2, 3, done);
  const admitted = async (org: string, ward: string, patient: string) => {
    const bed = await prisma.bed.create({ data: { organizationId: org, wardId: ward, label: `Obs-${org.slice(-4)}`, status: 'occupied' } });
    return prisma.admission.create({ data: { organizationId: org, patientId: patient, bedId: bed.id, wardId: ward } });
  };
  const obs = (org: string, admissionId: string, patientId: string) =>
    prisma.observation.create({
      data: { organizationId: org, admissionId, patientId, respiratoryRate: 16, spo2: 98, onOxygen: false, systolicBp: 120, heartRate: 70, consciousness: 'A', temperature: 37, news2: 0, redFlag: false, recordedById: 'x', recordedByName: 'x' },
    });
  const cAdm = await admitted(c.org, c.ward, (await prisma.patient.create({ data: { id: `P-INTEG-obs-${stamp}`, organizationId: c.org, name: 'Obs', init: 'O', age: 40, sex: 'F', blood: 'O+', phone: `0167${stamp.slice(-7)}` } })).id);
  await obs(c.org, cAdm.id, cAdm.patientId);

  const dT = await prisma.theatre.create({ data: { organizationId: d.org, name: 'OT' } });
  await surgery(d.org, dT.id, d.patient, 1, 3);
  await surgery(d.org, dT.id, d.patient, 2, 4); // overlaps the one before
  await surgery(d.org, dT.id, d.patient, 5, 6, { ...done, signOutAt: null }); // completed without sign out
  const dObsPatient = await prisma.patient.create({ data: { id: `P-INTEG-obsd-${stamp}`, organizationId: d.org, name: 'Obs', init: 'O', age: 40, sex: 'F', blood: 'O+', phone: `0166${stamp.slice(-7)}` } });
  const dAdm = await admitted(d.org, d.ward, dObsPatient.id);
  await obs(d.org, dAdm.id, d.patient); // charted against someone else's admission

  // Stock counts: an approved count whose difference is in the ledger (clean), and one whose is not (dirty).
  const counted = async (org: string, withMovement: boolean) => {
    const item = await prisma.inventoryItem.create({ data: { organizationId: org, name: `Counted ${org.slice(-4)}`, quantity: withMovement ? 3 : 5 } });
    await prisma.stockMovement.create({ data: { organizationId: org, itemId: item.id, delta: 5, balanceAfter: 5, reason: 'opening' } });
    const count = await prisma.stockCount.create({ data: { organizationId: org, status: 'approved', countedById: 'x', countedByName: 'x', lines: { create: [{ itemId: item.id, systemQty: 5, countedQty: 3 }] } } });
    if (withMovement) await prisma.stockMovement.create({ data: { organizationId: org, itemId: item.id, delta: -2, balanceAfter: 3, reason: 'adjust', refType: 'stockCount', refId: count.id } });
  };
  await counted(c.org, true);
  await counted(d.org, false);

  // Recovery: left for a ward on 10 (clean), for home on 7 (dirty).
  const recovered = async (org: string, theatreId: string, patientId: string, slot: number, destination: string, total: number) => {
    const op = await surgery(org, theatreId, patientId, slot, slot + 1, done);
    const r = await prisma.recoveryRecord.create({ data: { organizationId: org, caseId: op.id, arrivedAt: hours(slot + 1), handedOverByName: 'x', receivedByName: 'x', handoverNote: 'x', dischargedAt: hours(slot + 3), dischargedByName: 'x', destination } });
    // Two each until the total is reached, then ones: 10 is all twos, 7 is 2+2+1+1+1.
    const [activity, respiration, circulation, consciousness, saturation] = [0, 1, 2, 3, 4].map((i) => (i < total - 5 ? 2 : 1));
    await prisma.recoveryScore.create({ data: { recoveryId: r.id, activity, respiration, circulation, consciousness, saturation, total, takenAt: hours(slot + 2), takenByName: 'x' } });
  };
  await recovered(c.org, cT.id, c.patient, 7, 'ward', 10);
  await recovered(d.org, dT.id, d.patient, 9, 'home', 7);

  // Escalations: one raised by its own observation; one in the far clinic naming this clinic's admission.
  const cAlertObs = await obs(c.org, cAdm.id, cAdm.patientId);
  await prisma.escalationAlert.create({ data: { organizationId: c.org, admissionId: cAdm.id, observationId: cAlertObs.id, news2: 7, risk: 'high' } });
  const crossObs = await obs(c.org, cAdm.id, cAdm.patientId);
  await prisma.escalationAlert.create({ data: { organizationId: d.org, admissionId: cAdm.id, observationId: crossObs.id, news2: 7, risk: 'high' } });

  // Budgets: on this clinic's income account; and the far clinic budgeting against it.
  await prisma.budget.create({ data: { organizationId: c.org, year: 2032, month: 1, accountId: cInc.id, costCentreId: cCentre.id, amountBdt: 100, updatedById: 'x' } });
  await prisma.budget.create({ data: { organizationId: d.org, year: 2032, month: 1, accountId: cInc.id, amountBdt: 100, updatedById: 'x' } });

  // Procurement: an order whose figures are its receipts and payments, each posted.
  const purchaseOrder = async (org: string, supplier: string) => {
    const s = await prisma.supplier.create({ data: { organizationId: org, name: supplier } });
    const item = await prisma.inventoryItem.create({ data: { organizationId: org, name: `PO item ${supplier}`, quantity: 0 } });
    return prisma.purchaseOrder.create({
      data: { organizationId: org, supplierId: s.id, status: 'received', totalBdt: 50, receivedBdt: 50, paidBdt: 20, createdById: 'x', createdByName: 'x', lines: { create: [{ itemId: item.id, quantity: 5, unitCostBdt: 10, receivedQty: 5 }] } },
      include: { lines: true },
    });
  };
  const cPo = await purchaseOrder(c.org, 'Clean supplier');
  const cGr = await prisma.goodsReceipt.create({ data: { organizationId: c.org, orderId: cPo.id, valueBdt: 50, receivedById: 'x', receivedByName: 'x', lines: { create: [{ orderLineId: cPo.lines[0]!.id, quantity: 5, batchNo: 'C' }] } } });
  const cPay = await prisma.supplierPayment.create({ data: { organizationId: c.org, orderId: cPo.id, amountBdt: 20, method: 'cash', recordedById: 'x', recordedByName: 'x' } });
  await entry(c.org, [{ accountId: cA.id, debitBdt: 50 }, { accountId: cB.id, creditBdt: 50 }], { entryDate: new Date(), source: 'goodsReceipt', sourceRef: cGr.id });
  await entry(c.org, [{ accountId: cB.id, debitBdt: 20 }, { accountId: cA.id, creditBdt: 20 }], { entryDate: new Date(), source: 'supplierPayment', sourceRef: cPay.id });

  // A return of one unit, posted, and the quote the order was accepted from.
  await prisma.purchaseOrder.update({ where: { id: cPo.id }, data: { returnedBdt: 10, lines: { update: { where: { id: cPo.lines[0]!.id }, data: { returnedQty: 1 } } } } });
  const cRet = await prisma.purchaseReturn.create({ data: { organizationId: c.org, orderId: cPo.id, valueBdt: 10, reason: 'Broken', returnedById: 'x', returnedByName: 'x', lines: { create: [{ orderLineId: cPo.lines[0]!.id, quantity: 1, batchNo: 'C' }] } } });
  await entry(c.org, [{ accountId: cB.id, debitBdt: 10 }, { accountId: cA.id, creditBdt: 10 }], { entryDate: new Date(), source: 'purchaseReturn', sourceRef: cRet.id });
  const cReq = await prisma.purchaseRequisition.create({ data: { organizationId: c.org, status: 'ordered', requestedById: 'x', requestedByName: 'x' } });
  await prisma.purchaseOrder.update({ where: { id: cPo.id }, data: { requisitionId: cReq.id } });
  await prisma.supplierQuotation.create({ data: { organizationId: c.org, requisitionId: cReq.id, supplierId: cPo.supplierId, status: 'accepted', totalBdt: 50, orderId: cPo.id, recordedById: 'x', recordedByName: 'x' } });

  const dPo = await purchaseOrder(d.org, 'Dirty supplier'); // claims 50 received and 20 paid, with no receipt and no payment behind it
  // Contracts: the clean order is at its contract price, the dirty one above a contract agreed before it.
  const contract = (org: string, po: { supplierId: string; lines: Array<{ itemId: string }> }, unitCostBdt: number) =>
    prisma.supplierContract.create({ data: { organizationId: org, supplierId: po.supplierId, itemId: po.lines[0]!.itemId, unitCostBdt, validFrom: daysAgo(30), validTo: daysAgo(-30), createdAt: daysAgo(1), createdById: 'x', createdByName: 'x' } });
  await contract(c.org, cPo, 10);
  await contract(d.org, dPo, 5);
  const dReq = await prisma.purchaseRequisition.create({ data: { organizationId: d.org, status: 'approved', requestedById: 'x', requestedByName: 'x' } });
  await prisma.supplierQuotation.create({ data: { organizationId: d.org, requisitionId: dReq.id, supplierId: dPo.supplierId, status: 'accepted', totalBdt: 50, recordedById: 'x', recordedByName: 'x' } }); // accepted, and no order made
  await prisma.goodsReceipt.create({ data: { organizationId: d.org, orderId: dPo.id, valueBdt: 30, receivedById: 'x', receivedByName: 'x' } }); // and never posted

  // Credit notes: the clean invoice credited 100 with its note and a refund on itself; the dirty one claims a credit with no note, and a note whose refund is money in.
  const cInv = await prisma.invoice.create({ data: { organizationId: c.org, patientId: c.patient, number: `CN-C-${Date.now()}`, status: 'paid', subtotalBdt: 500, totalBdt: 400, creditedBdt: 100, paidBdt: 400, issuedAt: new Date() } });
  await prisma.invoicePayment.create({ data: { invoiceId: cInv.id, amountBdt: 500 } });
  const cRefund = await prisma.invoicePayment.create({ data: { invoiceId: cInv.id, amountBdt: -100 } });
  await prisma.creditNote.create({ data: { organizationId: c.org, invoiceId: cInv.id, number: `CN-C-${Date.now()}-1`, amountBdt: 100, reason: 'r', refundPaymentId: cRefund.id, issuedById: 'x', issuedByName: 'x', decidedAt: new Date() } });
  const dInv = await prisma.invoice.create({ data: { organizationId: d.org, patientId: d.patient, number: `CN-D-${Date.now()}`, status: 'paid', subtotalBdt: 500, totalBdt: 400, creditedBdt: 100, paidBdt: 400, issuedAt: new Date() } });
  const dPay = await prisma.invoicePayment.create({ data: { invoiceId: dInv.id, amountBdt: 400 } });
  await prisma.creditNote.create({ data: { organizationId: d.org, invoiceId: dInv.id, number: `CN-D-${Date.now()}-1`, amountBdt: 50, reason: 'r', refundPaymentId: dPay.id, issuedById: 'x', issuedByName: 'x', decidedAt: new Date() } });
  // Controlled drugs: the clean one moved by an approved count, the dirty one adjusted by hand after it was marked.
  for (const [org, refType] of [[c.org, 'stockCount'], [d.org, null]] as const) {
    const item = await prisma.inventoryItem.create({ data: { organizationId: org, name: `Morphine ${org}`, quantity: 9, controlled: true, controlledSince: daysAgo(2) } });
    await prisma.stockMovement.create({ data: { organizationId: org, itemId: item.id, delta: 10, balanceAfter: 10, reason: 'opening' } });
    await prisma.stockMovement.create({ data: { organizationId: org, itemId: item.id, delta: -1, balanceAfter: 9, reason: 'adjust', refType } });
  }

  // Cashier shifts: the clean one closed at its float, the dirty one expecting more than it took.
  await prisma.cashierShift.create({ data: { organizationId: c.org, cashierId: 'x', cashierName: 'Clean', openingFloatBdt: 500, closedAt: new Date(), expectedCashBdt: 500, countedCashBdt: 500 } });
  await prisma.cashierShift.create({ data: { organizationId: d.org, cashierId: 'x', cashierName: 'Dirty', openingFloatBdt: 500, closedAt: new Date(), expectedCashBdt: 900, countedCashBdt: 900 } });
  // Pharmacy returns, transfers and goods refused at the door: each count kept in two places must agree.
  for (const [t, clean] of [[c, true], [d, false]] as const) {
    const a = await prisma.inventoryItem.create({ data: { organizationId: t.org, name: `Move A ${t.org}`, quantity: 0 } });
    const b = await prisma.inventoryItem.create({ data: { organizationId: t.org, name: `Move B ${t.org}`, quantity: 0 } });
    const rx = await prisma.prescription.create({ data: { patientId: t.patient, doctorId: 'x', status: 'issued' as never } });
    const order = await prisma.pharmacyOrder.create({ data: { organizationId: t.org, patientId: t.patient, prescriptionId: rx.id, status: 'dispensed' } });
    // Two units dispensed and two brought back; the dirty one has no return behind the figure.
    const line = await prisma.pharmacyDispenseLine.create({ data: { organizationId: t.org, orderId: order.id, itemId: a.id, quantity: 2, returnedQty: 2 } });
    await prisma.stockMovement.create({ data: { organizationId: t.org, itemId: a.id, delta: -2, balanceAfter: -2, reason: 'dispense' } });
    await prisma.stockMovement.create({ data: { organizationId: t.org, itemId: a.id, delta: 2, balanceAfter: 0, reason: 'patient_return' } });
    if (clean) await prisma.pharmacyReturn.create({ data: { organizationId: t.org, orderId: order.id, reason: 'r', returnedById: 'x', returnedByName: 'x', lines: { create: [{ dispenseLineId: line.id, quantity: 2 }] } } });
    // A transfer of three: the dirty one arrives as two.
    const transfer = await prisma.stockTransfer.create({ data: { organizationId: t.org, fromItemId: a.id, toItemId: b.id, quantity: 3, movedById: 'x', movedByName: 'x' } });
    await prisma.inventoryItem.update({ where: { id: a.id }, data: { quantity: 3 } });
    await prisma.stockMovement.create({ data: { organizationId: t.org, itemId: a.id, delta: 3, balanceAfter: 3, reason: 'adjust', refType: 'stockCount' } });
    await prisma.stockMovement.create({ data: { organizationId: t.org, itemId: a.id, delta: -3, balanceAfter: 0, reason: 'transfer_out', refType: 'stockTransfer', refId: transfer.id } });
    await prisma.inventoryItem.update({ where: { id: a.id }, data: { quantity: 0 } });
    const arrived = clean ? 3 : 2;
    await prisma.stockMovement.create({ data: { organizationId: t.org, itemId: b.id, delta: arrived, balanceAfter: arrived, reason: 'transfer_in', refType: 'stockTransfer', refId: transfer.id } });
    await prisma.inventoryItem.update({ where: { id: b.id }, data: { quantity: arrived } });
    // An order line with five refused; the dirty one has no receipt saying so.
    const supplier = await prisma.supplier.create({ data: { organizationId: t.org, name: `Inspected ${t.org}` } });
    const po = await prisma.purchaseOrder.create({ data: { organizationId: t.org, supplierId: supplier.id, status: 'issued', createdById: 'x', createdByName: 'x', lines: { create: [{ itemId: a.id, quantity: 10, unitCostBdt: 1, rejectedQty: 5 }] } }, include: { lines: true } });
    if (clean) await prisma.goodsReceipt.create({ data: { organizationId: t.org, orderId: po.id, valueBdt: 0, receivedById: 'x', receivedByName: 'x', lines: { create: [{ orderLineId: po.lines[0]!.id, quantity: 0, batchNo: 'R', rejectedQty: 5, rejectReason: 'damaged' }] } } });
  }

  // Loans and gratuity. Clean: a loan paid out on the ledger and repaid by an
  // approved payroll, whose gratuity accrual is posted. Dirty: a loan marked
  // repaid with nothing taken back and no payout entry; an accrual not posted.
  for (const [t, clean] of [[c, true], [d, false]] as const) {
    await prisma.ledgerAccount.createMany({ data: [['1300', 'asset'], ['1000', 'asset'], ['2400', 'liability'], ['5010', 'expense']].map(([code, type]) => ({ organizationId: t.org, code: code!, name: code!, type: type! })), skipDuplicates: true });
    const acc = Object.fromEntries((await prisma.ledgerAccount.findMany({ where: { organizationId: t.org, code: { in: ['1300', '1000', '2400', '5010'] } } })).map((a) => [a.code, a.id]));
    const emp = await prisma.employee.create({ data: { organizationId: t.org, name: 'Borrower', designation: 'x', joinedAt: new Date(Date.UTC(2020, 0, 1)), basicBdt: 1000 } });
    const run = await prisma.payrollRun.create({ data: { organizationId: t.org, period: '2001-01', status: 'approved', preparedById: 'x', preparedByName: 'x' } });
    const slip = await prisma.payslip.create({ data: { runId: run.id, employeeId: emp.id, basicBdt: 1000, allowancesBdt: 0, grossBdt: 1000, daysInMonth: 31, unpaidDays: 0, deductionBdt: 0, loanBdt: clean ? 500 : 0, netBdt: clean ? 500 : 1000 } });
    const loan = await prisma.employeeLoan.create({ data: { organizationId: t.org, employeeId: emp.id, principalBdt: 500, instalmentBdt: 500, reason: 'r', status: 'repaid', requestedById: 'x', requestedByName: 'x', decidedAt: new Date() } });
    if (clean) {
      await prisma.loanRepayment.create({ data: { loanId: loan.id, payslipId: slip.id, amountBdt: 500 } });
      await prisma.journalEntry.create({ data: { organizationId: t.org, entryDate: new Date(), memo: 'loan', source: 'staffLoan', sourceRef: loan.id, postedById: 'x', postedByName: 'x', lines: { create: [{ accountId: acc['1300']!, debitBdt: 500 }, { accountId: acc['1000']!, creditBdt: 500 }] } } });
    }
    await prisma.gratuityAccrual.create({ data: { organizationId: t.org, employeeId: emp.id, runId: run.id, amountBdt: 80, earnedToDateBdt: 80 } });
    if (clean) await prisma.journalEntry.create({ data: { organizationId: t.org, entryDate: new Date(), memo: 'gratuity', source: 'gratuity', sourceRef: run.id, postedById: 'x', postedByName: 'x', lines: { create: [{ accountId: acc['5010']!, debitBdt: 80 }, { accountId: acc['2400']!, creditBdt: 80 }] } } });
  }

  // A pending credit has not moved the bill: clean when the invoice ignores it, dirty when it counted it.
  for (const [t, credited] of [[c, 0], [d, 50]] as const) {
    const inv = await prisma.invoice.create({ data: { organizationId: t.org, patientId: t.patient, number: `PEND-${t.org}`, status: 'issued', subtotalBdt: 500, totalBdt: 500 - credited, creditedBdt: credited } });
    await prisma.creditNote.create({ data: { organizationId: t.org, invoiceId: inv.id, number: `CN-PEND-${t.org}`, amountBdt: 50, reason: 'waiting', status: 'pending', issuedById: 'x', issuedByName: 'x' } });
  }

  // Prescriptions: the clean one amended by a correction that names it, the dirty one marked amended with none.
  const rxOf = (t: { patient: string }, extra: Record<string, unknown>) =>
    prisma.prescription.create({ data: { patientId: t.patient, doctorId: 'x', issuedAt: new Date(), ...extra } as never });
  const cRx = await rxOf(c, { status: 'amended' });
  await rxOf(c, { status: 'issued', amendsId: cRx.id, amendReason: 'corrected' });
  await rxOf(d, { status: 'amended' });
  // Lab reports. Clean: released at version 2, its first version superseded and its amendment on record.
  const labOf = (t: { org: string; patient: string }, extra: Record<string, unknown>) =>
    prisma.labOrder.create({ data: { organizationId: t.org, patientId: t.patient, orderedById: 'x', status: 'completed', verifiedAt: new Date(), deliveredAt: new Date(), ...extra } as never });
  const signed = { verifiedAt: new Date(), verifiedById: 'x' };
  const cLab = await labOf(c, { reportVersion: 2 });
  await prisma.labResult.create({ data: { orderId: cLab.id, analyte: 'Hb', value: '5', version: 1, supersededAt: new Date(), ...signed } });
  await prisma.labResult.create({ data: { orderId: cLab.id, analyte: 'Hb', value: '15', version: 2, ...signed } });
  await prisma.labReportAmendment.create({ data: { orderId: cLab.id, version: 2, reason: 'decimal', amendedById: 'x', amendedByName: 'x' } });
  // Dirty: a released report with an unsigned result; and one at version 2 that nobody amended.
  const dUnsigned = await labOf(d, {});
  await prisma.labResult.create({ data: { orderId: dUnsigned.id, analyte: 'Hb', value: '9' } });
  const dVersion = await labOf(d, { reportVersion: 2 });
  await prisma.labResult.create({ data: { orderId: dVersion.id, analyte: 'Hb', value: '9', version: 2, ...signed } });
  // Notes: the clean one amended by a signed note, the dirty one marked amended with nothing behind it.
  const cNote = await prisma.clinicalNote.create({ data: { organizationId: c.org, patientId: c.patient, kind: 'progress', body: 'b', status: 'amended', signedAt: new Date(), authorId: 'x', authorName: 'x' } });
  await prisma.clinicalNote.create({ data: { organizationId: c.org, patientId: c.patient, kind: 'progress', body: 'b2', status: 'signed', signedAt: new Date(), authorId: 'x', authorName: 'x', amendsId: cNote.id, amendReason: 'r' } });
  await prisma.clinicalNote.create({ data: { organizationId: d.org, patientId: d.patient, kind: 'progress', body: 'b', status: 'amended', signedAt: new Date(), authorId: 'x', authorName: 'x' } });

  // Equipment. Clean: a repair whose two parts were drawn for it; a contract
  // ended early and the next starting the day after; a reaction with its
  // incident. Dirty: a part never drawn, two contracts sharing a day, and a
  // reaction nobody reported.
  for (const [t, clean] of [[c, true], [d, false]] as const) {
    const eq = await prisma.equipment.create({ data: { organizationId: t.org, name: `Pump ${t.org}` } });
    const rec = await prisma.equipmentServiceRecord.create({ data: { organizationId: t.org, equipmentId: eq.id, kind: 'repair' } });
    const part = await prisma.inventoryItem.create({ data: { organizationId: t.org, name: `Fuse ${t.org}`, quantity: 0 } });
    await prisma.equipmentPartUse.create({ data: { organizationId: t.org, serviceRecordId: rec.id, itemId: part.id, quantity: 2 } });
    await prisma.stockMovement.create({ data: { organizationId: t.org, itemId: part.id, delta: 2, balanceAfter: 2, reason: 'opening' } });
    if (clean) await prisma.stockMovement.create({ data: { organizationId: t.org, itemId: part.id, delta: -2, balanceAfter: 0, reason: 'dispense', refType: 'equipmentService', refId: rec.id } });
    else await prisma.inventoryItem.update({ where: { id: part.id }, data: { quantity: 2 } });
    const on = (s: string) => new Date(`${s}T00:00:00Z`);
    await prisma.equipmentContract.create({ data: { organizationId: t.org, equipmentId: eq.id, kind: 'amc', vendor: 'First', startsOn: on('2025-01-01'), endsOn: on('2025-12-31'), endedOn: on('2025-06-30'), endReason: 'vendor closed', createdById: 'x' } });
    await prisma.equipmentContract.create({ data: { organizationId: t.org, equipmentId: eq.id, kind: 'amc', vendor: 'Second', startsOn: on(clean ? '2025-07-01' : '2025-06-30'), endsOn: on('2026-06-30'), createdById: 'x' } });
    const issue = await prisma.bloodIssue.findFirstOrThrow({ where: { organizationId: t.org } });
    const tf = await prisma.bloodTransfusion.create({ data: { organizationId: t.org, issueId: issue.id, checkedByName: 'x', secondCheckerName: 'y', startedAt: daysAgo(1), recordedByName: 'x', reaction: 'febrile' } });
    if (clean) await prisma.incident.create({ data: { organizationId: t.org, kind: 'transfusion', occurredAt: daysAgo(1), location: 'Ward', narrative: 'febrile', transfusionId: tf.id, reportedById: 'x', reportedByName: 'x' } });
  }

  // Blood components and the cold chain. Clean: a processed whole-blood unit
  // and its red cells, kept in a red-cell fridge read in range, and a unit
  // held and kept. Dirty: a component of a parent never closed, a processed
  // unit with no components, red cells in a platelet fridge, a warm reading
  // flagged in range, and a unit issued while held.
  for (const [t, clean] of [[c, true], [d, false]] as const) {
    const collectedAt = daysAgo(1);
    const bu = (unitNo: string, extra: Record<string, unknown>) =>
      prisma.bloodUnit.create({ data: { organizationId: t.org, unitNo: `${unitNo}-${t.org}`, bloodGroup: 'A+', component: 'packed_red_cells', volumeMl: 250, collectedAt, expiresAt: daysAgo(-20), status: 'available', receivedById: 'x', ...extra } });
    const whole = await bu('WB', { component: 'whole_blood', volumeMl: 450, status: clean ? 'processed' : 'available' });
    const red = await prisma.bloodFridge.create({ data: { organizationId: t.org, name: 'Red', kind: 'red_cells' } });
    const plt = await prisma.bloodFridge.create({ data: { organizationId: t.org, name: 'Platelets', kind: 'platelets' } });
    await bu('RC', { parentUnitId: whole.id, fridgeId: clean ? red.id : plt.id });
    if (!clean) await bu('WB2', { component: 'whole_blood', volumeMl: 450, status: 'processed' });
    const reading = await prisma.bloodFridgeReading.create({ data: { organizationId: t.org, fridgeId: red.id, celsius: clean ? 4 : 9, inRange: true, readAt: daysAgo(1), recordedById: 'x', recordedByName: 'x' } });
    const held = await bu('HELD', { status: clean ? 'available' : 'issued' });
    await prisma.bloodColdChainHold.create({ data: { organizationId: t.org, unitId: held.id, readingId: reading.id, ...(clean && { decision: 'keep', note: 'ok', decidedById: 'x', decidedByName: 'x', decidedAt: new Date() }) } });
  }

  // The outbox. Clean: a push to the clinic's own doctor, sent, and one
  // waiting for its next try. Dirty: a push queued for the other clinic's
  // doctor, and a message two days past due.
  for (const [t, clean] of [[c, true], [d, false]] as const) {
    await prisma.notificationOutbox.create({ data: { organizationId: t.org, eventKey: `integ-push-${t.org}`, channel: 'push', recipient: clean ? t.doctorUser : c.doctorUser, body: 'b', status: 'sent', attempts: 1, sentAt: new Date() } });
    await prisma.notificationOutbox.create({ data: { organizationId: t.org, eventKey: `integ-sms-${t.org}`, channel: 'sms', recipient: '01700000000', body: 'b', attempts: 2, nextAttemptAt: clean ? daysAgo(-1) : daysAgo(2) } });
  }

  // The name key: the clean clinic's is for the name the patient has; the dirty one's is for a name since changed.
  await prisma.patient.update({ where: { id: c.patient }, data: { nameKey: 'pt', nameKeyFor: 'Pat' } });
  await prisma.patient.update({ where: { id: d.patient }, data: { nameKey: 'ld', nameKeyFor: 'Old Name' } });

  // Branches. Clean: equipment given the clinic's default branch by the
  // database. Dirty: a row with no branch, a row in the clean clinic's branch,
  // a doctor assigned to the clean clinic's branch, and no default branch. The
  // triggers refuse all four, so they are switched off for the one transaction
  // that plants them -- which is how a hand-run UPDATE, or a restore without
  // triggers, would get them in.
  for (const t of [c, d]) await prisma.equipment.create({ data: { organizationId: t.org, name: 'Monitor' } });
  const cleanBranch = await prisma.branch.findFirstOrThrow({ where: { organizationId: c.org, isDefault: true } });
  const loose = await prisma.equipment.create({ data: { organizationId: d.org, name: 'Pump' } });
  const stray = await prisma.equipment.create({ data: { organizationId: d.org, name: 'Scope' } });
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SET LOCAL session_replication_role = replica`;
    await tx.$executeRaw`UPDATE "Equipment" SET "branchId" = NULL WHERE "id" = ${loose.id}`;
    await tx.$executeRaw`UPDATE "Equipment" SET "branchId" = ${cleanBranch.id} WHERE "id" = ${stray.id}`;
    await tx.$executeRaw`INSERT INTO "UserBranch" ("id", "userId", "branchId") VALUES (${`ub-${d.org}`}, ${d.doctorUser}, ${cleanBranch.id})`;
  });
  await prisma.branch.updateMany({ where: { organizationId: d.org }, data: { isDefault: false } });

  // Analyser results. Clean: a result posted by the clinic's own device. Dirty:
  // one on the dirty clinic's order, posted by the clean clinic's device.
  const device = await prisma.analyserDevice.create({ data: { organizationId: c.org, name: 'XN', keyHash: `integ-${c.org}`, keyPrefix: 'x', createdById: 'x' } });
  for (const t of [c, d]) {
    const o = await prisma.labOrder.create({ data: { organizationId: t.org, patientId: t.patient, orderedById: 'x' } });
    await prisma.labResult.create({ data: { orderId: o.id, analyte: 'Hb', value: '13', enteredById: `device:${device.id}` } });
  }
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
