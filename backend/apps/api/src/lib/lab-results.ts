import { Prisma, prisma } from '@connected-care/db';
import { flagAbnormal, formatRange, parseNumeric, pickRange } from './lab-ranges.js';

/**
 * Turning entered results into LabResult rows, shared by hand entry and
 * analyser ingest (routes/lab.ts, routes/interop.ts) so that both resolve
 * reference ranges and flags the same way, from the catalogue and never from
 * the sender.
 */

export interface ResultInput {
  analyte: string;
  value: string;
  unit?: string;
  testId?: string;
  orderItemId?: string;
  note?: string;
}

export const refuse = (status: number, code: string, message: string) => ({ refused: { status, code, message } }) as const;

/**
 * The rows a set of entered results becomes, for this order's patient.
 *
 * Reference ranges are resolved server-side from the catalogue against this
 * patient's sex and age — never taken from the client, so a bench operator
 * cannot accidentally submit a range that makes an abnormal value look normal.
 */
export async function rowsFor(orgId: string, orderId: string, results: ResultInput[], enteredById: string) {
  const order = await prisma.labOrder.findFirst({
    where: { id: orderId, organizationId: orgId },
    include: { patient: { select: { sex: true, age: true } }, specimens: true, items: { select: { id: true } } },
  });
  if (!order) return refuse(404, 'NOT_FOUND', 'Order not found');

  const testIds = results.map((r) => r.testId).filter((t): t is string => Boolean(t));
  const tests = testIds.length ? await prisma.labTest.findMany({ where: { id: { in: testIds }, organizationId: orgId }, include: { ranges: true } }) : [];
  const byId = new Map(tests.map((t) => [t.id, t]));
  // Both ids come from the body. A testId from another clinic was skipped
  // for the range lookup and then stored anyway, and an orderItemId was never
  // checked against this order, so a result could point at another clinic's
  // test or at a line on someone else's order.
  const items = new Set(order.items.map((i) => i.id));
  if (testIds.some((t) => !byId.has(t))) return refuse(404, 'NOT_FOUND', 'Test not found');
  if (results.some((r) => r.orderItemId && !items.has(r.orderItemId))) return refuse(404, 'NOT_FOUND', 'Order item is not on this order');
  // Every sample taken for this order was turned away by the bench: there is
  // nothing these values could have been measured on.
  const usable = order.specimens.find((sp) => !sp.rejectedAt);
  if (order.specimens.length > 0 && !usable) return refuse(409, 'SAMPLE_REJECTED', 'The sample for this order was rejected. Collect another before entering results.');

  const rows = results.map((r, i) => {
    const test = r.testId ? byId.get(r.testId) : undefined;
    const range = test ? pickRange(test.ranges, { sex: order.patient.sex, age: order.patient.age }) : null;
    const numeric = parseNumeric(r.value);
    return {
      orderId,
      orderItemId: r.orderItemId ?? null,
      testId: r.testId ?? null,
      specimenId: usable?.id ?? null,
      analyte: r.analyte,
      value: r.value,
      numeric,
      unit: r.unit ?? test?.unit ?? null,
      refLow: range?.low ?? null,
      refHigh: range?.high ?? null,
      refText: formatRange(range),
      abnormal: flagAbnormal(numeric, range?.low, range?.high),
      note: r.note ?? null,
      enteredById,
      sortOrder: i,
    };
  });
  return { rows, order } as const;
}

/** The order's row lock: what result entry, verification, release and amendment all queue on. */
export const lockOrder = async (tx: Prisma.TransactionClient, orgId: string, id: string) =>
  (
    await tx.$queryRaw<Array<{ verifiedAt: Date | null; deliveredAt: Date | null; reportVersion: number; patientId: string; doctorId: string | null }>>`
      SELECT "verifiedAt", "deliveredAt", "reportVersion", "patientId", "doctorId" FROM "LabOrder" WHERE "id" = ${id} AND "organizationId" = ${orgId} FOR UPDATE`
  )[0];
