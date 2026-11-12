import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import { Prisma, prisma } from '@connected-care/db';
import { hasPermission, requirePermission } from '../plugins/permissions.js';
import { acceptablePayment, computeInvoice, dueOf, formatInvoiceNumber, statusFor } from '../lib/invoice-math.js';

/**
 * Patient billing.
 *
 * The rule running through every route: **money is derived, never accepted**.
 * Line amounts, totals and status are recomputed server-side from the lines and
 * the recorded payments, so a client cannot post a total that disagrees with
 * what was actually charged or collected.
 */

// Everyone who touches money. org_owner is included because a clinic owner who
// may void an invoice must obviously be able to see one first — omitting them
// made the void route unreachable for the only role allowed to use it.
/**
 * Billing is reached from every direction — the desk invoices a visit, a doctor
 * bills a consultation, the bench bills a test — which is why the old tier was
 * so wide. As permissions the breadth stays, but voiding an invoice and taking
 * a payment are no longer the same authority as reading one, so a facility can
 * give a cashier payment:record without invoice:void.
 */
const PRICES_READ = requirePermission('pricelist:read');
const INVOICE_READ = requirePermission('invoice:read');
const INVOICE_CREATE = requirePermission('invoice:create');

/**
 * Locks the invoice row until the transaction ends. Taking a payment and
 * voiding each read the invoice, decided, then wrote; two cashiers at once both
 * decided on the same read, so ten full payments were all taken, and a void
 * and a payment were both accepted. The decision is now made under the lock.
 */
const lockInvoice = (tx: Prisma.TransactionClient, id: string) => tx.$executeRaw`SELECT 1 FROM "Invoice" WHERE "id" = ${id} FOR UPDATE`;

/** Recompute the denormalised paid total and status from the payment rows. */
async function resyncInvoice(invoiceId: string, db: Prisma.TransactionClient = prisma) {
  const inv = await db.invoice.findUnique({
    where: { id: invoiceId },
    include: { payments: true },
  });
  if (!inv) return null;
  const paid = inv.payments.reduce((s, p) => s + p.amountBdt, 0);
  return db.invoice.update({
    where: { id: invoiceId },
    data: { paidBdt: paid, status: statusFor(inv.totalBdt, paid, Boolean(inv.voidedAt)) },
    include: { lines: { orderBy: { sortOrder: 'asc' } }, payments: { orderBy: { receivedAt: 'asc' } } },
  });
}

function serialize(inv: {
  id: string; number: string; status: string; subtotalBdt: number; discountBdt: number;
  totalBdt: number; paidBdt: number; note: string | null; createdAt: Date; issuedAt: Date | null;
  voidedAt: Date | null; voidReason: string | null; patientId: string;
  lines?: Array<{ id: string; description: string; qty: number; unitPriceBdt: number; amountBdt: number }>;
  payments?: Array<{ id: string; amountBdt: number; method: string; reference: string | null; receivedAt: Date }>;
  patient?: { name: string; phone: string } | null;
  creditedBdt?: number;
  creditNotes?: Array<{ id: string; number: string; amountBdt: number; reason: string; refundPaymentId: string | null; issuedByName: string; createdAt: Date }>;
}) {
  return {
    id: inv.id,
    number: inv.number,
    status: inv.status,
    subtotalBdt: inv.subtotalBdt,
    discountBdt: inv.discountBdt,
    totalBdt: inv.totalBdt,
    paidBdt: inv.paidBdt,
    creditedBdt: inv.creditedBdt ?? 0,
    dueBdt: dueOf(inv.totalBdt, inv.paidBdt),
    note: inv.note,
    patientId: inv.patientId,
    patient: inv.patient ?? null,
    createdAt: inv.createdAt.toISOString(),
    issuedAt: inv.issuedAt?.toISOString() ?? null,
    voidedAt: inv.voidedAt?.toISOString() ?? null,
    voidReason: inv.voidReason,
    lines: inv.lines ?? [],
    payments:
      inv.payments?.map((p) => ({
        id: p.id,
        amountBdt: p.amountBdt,
        method: p.method,
        reference: p.reference,
        receivedAt: p.receivedAt.toISOString(),
      })) ?? [],
    creditNotes:
      inv.creditNotes?.map((c) => ({
        id: c.id,
        number: c.number,
        amountBdt: c.amountBdt,
        reason: c.reason,
        refunded: Boolean(c.refundPaymentId),
        issuedByName: c.issuedByName,
        createdAt: c.createdAt.toISOString(),
      })) ?? [],
  };
}

export async function billingRoutes(app: FastifyInstance) {
  /* ── Price list ────────────────────────────────────────────────────────── */

  app.get('/billing/services', { preHandler: PRICES_READ }, async (request) => {
    const items = await prisma.serviceItem.findMany({
      where: { organizationId: request.user.orgId, active: true },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
    return items.map((i) => ({ id: i.id, code: i.code, name: i.name, category: i.category, priceBdt: i.priceBdt }));
  });

  app.post('/billing/services', { preHandler: requirePermission('pricelist:administer') }, async (request, reply) => {
    const body = z
      .object({
        code: z.string().trim().min(1).max(24),
        name: z.string().trim().min(2).max(120),
        category: z.enum(['consultation', 'procedure', 'bed', 'pharmacy', 'other']).default('other'),
        priceBdt: z.coerce.number().int().min(0),
      })
      .parse(request.body);
    const exists = await prisma.serviceItem.findFirst({ where: { organizationId: request.user.orgId, code: body.code } });
    if (exists) return reply.status(409).send({ error: { code: 'DUPLICATE', message: `Code ${body.code} already exists.` } });
    const item = await prisma.serviceItem.create({ data: { ...body, organizationId: request.user.orgId } });
    return { id: item.id, code: item.code, name: item.name, priceBdt: item.priceBdt };
  });

  /* ── Invoices ──────────────────────────────────────────────────────────── */

  const createSchema = z.object({
    patientId: z.string(),
    discountBdt: z.coerce.number().int().min(0).default(0),
    note: z.string().trim().max(300).optional(),
    appointmentId: z.string().optional(),
    labOrderId: z.string().optional(),
    prescriptionId: z.string().optional(),
    lines: z
      .array(
        z.object({
          description: z.string().trim().min(1).max(160),
          qty: z.coerce.number().int().min(1).max(999).default(1),
          unitPriceBdt: z.coerce.number().int().min(0),
          serviceItemId: z.string().optional(),
          labTestId: z.string().optional(),
        }),
      )
      .min(1),
  });

  app.post('/invoices', { preHandler: INVOICE_CREATE }, async (request, reply) => {
    const body = createSchema.parse(request.body);
    const patient = await prisma.patient.findFirst({
      where: { id: body.patientId, organizationId: request.user.orgId },
    });
    if (!patient) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient not found' } });

    const totals = computeInvoice(body.lines, body.discountBdt);

    // Sequence per clinic per day, so the printed number reads sensibly.
    const dayStart = new Date();
    dayStart.setHours(0, 0, 0, 0);
    const todayCount = await prisma.invoice.count({
      where: { organizationId: request.user.orgId, createdAt: { gte: dayStart } },
    });

    let invoice = null;
    for (let attempt = 1; attempt <= 5 && !invoice; attempt += 1) {
      try {
        invoice = await prisma.invoice.create({
          data: {
            organizationId: request.user.orgId,
            patientId: body.patientId,
            number: formatInvoiceNumber(todayCount + attempt),
            status: statusFor(totals.totalBdt, 0),
            subtotalBdt: totals.subtotalBdt,
            discountBdt: totals.discountBdt,
            totalBdt: totals.totalBdt,
            note: body.note,
            appointmentId: body.appointmentId,
            labOrderId: body.labOrderId,
            prescriptionId: body.prescriptionId,
            issuedById: request.user.sub,
            issuedAt: new Date(),
            lines: {
              create: totals.lines.map((l, i) => ({
                description: l.description,
                qty: l.qty,
                unitPriceBdt: l.unitPriceBdt,
                amountBdt: l.amountBdt,
                serviceItemId: body.lines[i]?.serviceItemId,
                labTestId: body.lines[i]?.labTestId,
                sortOrder: i,
              })),
            },
          },
          include: { lines: { orderBy: { sortOrder: 'asc' } }, payments: true, patient: { select: { name: true, phone: true } } },
        });
      } catch {
        /* number clash under concurrency — take the next one */
      }
    }
    if (!invoice) {
      return reply.status(500).send({ error: { code: 'NUMBER_CLASH', message: 'Could not allocate an invoice number.' } });
    }
    return serialize(invoice);
  });

  /**
   * Bill a verified lab order from its own items, so a diagnostic centre does
   * not retype prices that are already in the catalogue.
   */
  app.post('/invoices/from-lab-order/:id', { preHandler: INVOICE_CREATE }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const order = await prisma.labOrder.findFirst({
      where: { id, organizationId: request.user.orgId },
      include: { items: true },
    });
    if (!order) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Lab order not found' } });
    if (order.items.length === 0) {
      return reply.status(400).send({ error: { code: 'NO_ITEMS', message: 'This order has no tests to bill.' } });
    }
    const already = await prisma.invoice.findFirst({ where: { labOrderId: id, voidedAt: null } });
    if (already) {
      return reply.status(409).send({ error: { code: 'ALREADY_BILLED', message: `Already billed as ${already.number}.` } });
    }

    const totals = computeInvoice(order.items.map((i) => ({ description: i.name, qty: 1, unitPriceBdt: i.priceBdt })));
    const dayStart = new Date();
    dayStart.setHours(0, 0, 0, 0);
    const todayCount = await prisma.invoice.count({
      where: { organizationId: request.user.orgId, createdAt: { gte: dayStart } },
    });

    const invoice = await prisma.invoice.create({
      data: {
        organizationId: request.user.orgId,
        patientId: order.patientId,
        labOrderId: id,
        number: formatInvoiceNumber(todayCount + 1),
        status: statusFor(totals.totalBdt, 0),
        subtotalBdt: totals.subtotalBdt,
        discountBdt: 0,
        totalBdt: totals.totalBdt,
        issuedById: request.user.sub,
        issuedAt: new Date(),
        lines: {
          create: totals.lines.map((l, i) => ({
            description: l.description,
            qty: l.qty,
            unitPriceBdt: l.unitPriceBdt,
            amountBdt: l.amountBdt,
            labTestId: order.items[i]?.testId ?? undefined,
            sortOrder: i,
          })),
        },
      },
      include: { lines: { orderBy: { sortOrder: 'asc' } }, payments: true, patient: { select: { name: true, phone: true } } },
    });
    return serialize(invoice);
  });

  /**
   * Bill an imaging study, at a price-list item's price or one given at the
   * desk. A study is billed once while that invoice stands -- a partial unique
   * index, so two clerks billing at once cannot both succeed; voiding the
   * invoice frees the study to be billed again.
   */
  app.post('/invoices/from-imaging-order/:id', { preHandler: INVOICE_CREATE }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({ serviceItemId: z.string().min(1).optional(), unitPriceBdt: z.number().int().min(0).max(10_000_000).optional() })
      .refine((b) => (b.serviceItemId === undefined) !== (b.unitPriceBdt === undefined), 'Give a price-list item or a price, not both')
      .parse(request.body ?? {});
    const orgId = request.user.orgId;
    const study = await prisma.imagingOrder.findFirst({ where: { id, organizationId: orgId }, select: { id: true, patientId: true, status: true, modality: true, studyName: true } });
    if (!study) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Imaging order not found' } });
    if (study.status === 'cancelled') return reply.status(409).send({ error: { code: 'CANCELLED', message: 'A cancelled study is not billed.' } });
    let line = { description: `${study.modality.toUpperCase()} — ${study.studyName}`, unitPriceBdt: body.unitPriceBdt ?? 0, serviceItemId: undefined as string | undefined };
    if (body.serviceItemId) {
      const item = await prisma.serviceItem.findFirst({ where: { id: body.serviceItemId, organizationId: orgId, active: true }, select: { id: true, name: true, priceBdt: true } });
      if (!item) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Price-list item not found' } });
      line = { description: `${item.name} — ${study.studyName}`, unitPriceBdt: item.priceBdt, serviceItemId: item.id };
    }
    const already = async () => prisma.invoice.findFirst({ where: { imagingOrderId: id, voidedAt: null }, select: { number: true } });
    const billed = await already();
    if (billed) return reply.status(409).send({ error: { code: 'ALREADY_BILLED', message: `Already billed as ${billed.number}.` } });

    const totals = computeInvoice([{ description: line.description, qty: 1, unitPriceBdt: line.unitPriceBdt }]);
    const dayStart = new Date();
    dayStart.setHours(0, 0, 0, 0);
    const todayCount = await prisma.invoice.count({ where: { organizationId: orgId, createdAt: { gte: dayStart } } });
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      try {
        const invoice = await prisma.invoice.create({
          data: {
            organizationId: orgId,
            patientId: study.patientId,
            imagingOrderId: id,
            number: formatInvoiceNumber(todayCount + attempt),
            status: statusFor(totals.totalBdt, 0),
            subtotalBdt: totals.subtotalBdt,
            discountBdt: 0,
            totalBdt: totals.totalBdt,
            issuedById: request.user.sub,
            issuedAt: new Date(),
            lines: { create: [{ description: line.description, qty: 1, unitPriceBdt: line.unitPriceBdt, amountBdt: totals.totalBdt, serviceItemId: line.serviceItemId, sortOrder: 0 }] },
          },
          include: { lines: { orderBy: { sortOrder: 'asc' } }, payments: true, patient: { select: { name: true, phone: true } } },
        });
        return reply.status(201).send(serialize(invoice));
      } catch (err) {
        if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== 'P2002') throw err;
        // Either the study was billed in the meantime, or the number was taken: tell them apart.
        const raced = await already();
        if (raced) return reply.status(409).send({ error: { code: 'ALREADY_BILLED', message: `Already billed as ${raced.number}.` } });
      }
    }
    return reply.status(500).send({ error: { code: 'NUMBER_CLASH', message: 'Could not allocate an invoice number.' } });
  });

  app.get('/invoices', { preHandler: INVOICE_READ }, async (request) => {
    const { status, patientId, from, to } = request.query as {
      status?: string; patientId?: string; from?: string; to?: string;
    };
    const invoices = await prisma.invoice.findMany({
      where: {
        organizationId: request.user.orgId,
        ...(status && status !== 'all' ? (status === 'due' ? { status: { in: ['issued', 'partly_paid'] } } : { status }) : {}),
        ...(patientId ? { patientId } : {}),
        ...(from || to
          ? { createdAt: { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lte: new Date(to) } : {}) } }
          : {}),
      },
      include: { lines: { orderBy: { sortOrder: 'asc' } }, payments: true, creditNotes: { orderBy: { createdAt: 'asc' } }, patient: { select: { name: true, phone: true } } },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return invoices.map(serialize);
  });

  app.get('/invoices/:id', { preHandler: INVOICE_READ }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const inv = await prisma.invoice.findFirst({
      where: { id, organizationId: request.user.orgId },
      include: {
        lines: { orderBy: { sortOrder: 'asc' } },
        payments: { orderBy: { receivedAt: 'asc' } },
        creditNotes: { orderBy: { createdAt: 'asc' } },
        patient: { select: { name: true, phone: true } },
      },
    });
    if (!inv) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Invoice not found' } });
    return serialize(inv);
  });

  /* ── Payments ──────────────────────────────────────────────────────────── */

  app.post('/invoices/:id/payments', { preHandler: requirePermission('payment:record') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = z
      .object({
        amountBdt: z.coerce.number().int(),
        method: z.enum(['cash', 'bkash', 'nagad', 'rocket', 'card', 'other']).default('cash'),
        reference: z.string().trim().max(80).optional(),
        note: z.string().trim().max(200).optional(),
      })
      .parse(request.body);

    const outcome = await prisma.$transaction(async (tx) => {
      await lockInvoice(tx, id);
      const inv = await tx.invoice.findFirst({ where: { id, organizationId: request.user.orgId } });
      if (!inv) return { failed: true, status: 404, code: 'NOT_FOUND', message: 'Invoice not found' } as const;
      if (inv.voidedAt) return { failed: true, status: 409, code: 'VOIDED', message: 'This invoice is void.' } as const;
      const check = acceptablePayment(inv.totalBdt, inv.paidBdt, body.amountBdt);
      if (!check.ok) return { failed: true, status: 400, code: 'BAD_PAYMENT', message: check.reason } as const;
      // The receiver's open shift, held FOR SHARE so its close (FOR UPDATE)
      // waits for this payment or this payment sees it closed -- never a
      // payment counted into a drawer that was already counted.
      const [shift] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "CashierShift"
        WHERE "organizationId" = ${request.user.orgId} AND "cashierId" = ${request.user.sub} AND "closedAt" IS NULL
        FOR SHARE`;
      await tx.invoicePayment.create({
        data: {
          invoiceId: id,
          amountBdt: check.amount,
          method: body.method,
          reference: body.reference,
          note: body.note,
          receivedById: request.user.sub,
          shiftId: shift?.id ?? null,
        },
      });
      return { inv, amount: check.amount, updated: await resyncInvoice(id, tx) };
    });
    if (outcome.failed) {
      return reply.status(outcome.status).send({ error: { code: outcome.code, message: outcome.message } });
    }
    const { inv, updated } = outcome;
    const check = { amount: outcome.amount };

    await prisma.auditLog.create({
      data: {
        organizationId: request.user.orgId,
        actorId: request.user.sub,
        actorName: request.user.name ?? 'Counter',
        actorRole: request.user.role,
        action: 'billing.payment_received',
        target: id,
        detail: `৳${check.amount} ${body.method} against ${inv.number}`,
      },
    });

    return updated ? serialize({ ...updated, patient: null }) : reply.status(500).send({ error: { code: 'RESYNC', message: 'Payment saved but totals failed to refresh.' } });
  });

  /**
   * Void rather than delete. A cancelled bill that vanishes is a hole in the
   * day's reconciliation; a voided one still shows, with its reason.
   */
  app.post('/invoices/:id/void', { preHandler: requirePermission('invoice:void') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = z.object({ reason: z.string().trim().min(3).max(200) }).parse(request.body);
    const outcome = await prisma.$transaction(async (tx) => {
      await lockInvoice(tx, id);
      const inv = await tx.invoice.findFirst({ where: { id, organizationId: request.user.orgId } });
      if (!inv) return { failed: true, status: 404, code: 'NOT_FOUND', message: 'Invoice not found' } as const;
      if (inv.voidedAt) return { failed: true, status: 409, code: 'VOIDED', message: 'Already void.' } as const;
      if (inv.paidBdt > 0) {
        return { failed: true, status: 409, code: 'HAS_PAYMENTS', message: 'Money has been taken against this invoice. Credit it in full instead: the credit note refunds what was paid.' } as const;
      }
      await tx.invoice.update({
        where: { id },
        data: { status: 'void', voidedAt: new Date(), voidedById: request.user.sub, voidReason: body.reason },
      });
      return { inv };
    });
    if (outcome.failed) {
      return reply.status(outcome.status).send({ error: { code: outcome.code, message: outcome.message } });
    }
    const { inv } = outcome;
    await prisma.auditLog.create({
      data: {
        organizationId: request.user.orgId,
        actorId: request.user.sub,
        actorName: request.user.name ?? 'Admin',
        actorRole: request.user.role,
        action: 'billing.invoice_voided',
        target: id,
        detail: `${inv.number}: ${body.reason}`,
      },
    });
    return { status: 'void' };
  });

  /**
   * A credit note takes part or all of an issued invoice off the bill. The
   * total falls by the amount (creditedBdt keeps the running sum), and if the
   * patient has now paid more than the bill, the difference goes back to them
   * in the same transaction -- a negative payment, attached to the refunder's
   * open cashier shift like any other -- so an invoice is never left
   * overpaid. Returning money needs payment:refund as well as the credit's
   * invoice:void, and says how it went back.
   */
  app.post('/invoices/:id/credit-notes', { preHandler: requirePermission('invoice:void') }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({
        amountBdt: z.number().int().min(1).max(100_000_000),
        reason: z.string().trim().min(3).max(300),
        refundMethod: z.enum(['cash', 'bkash', 'nagad', 'rocket', 'card', 'other']).optional(),
      })
      .parse(request.body);
    const orgId = request.user.orgId;
    const mayRefund = await hasPermission(request, 'payment:refund');
    const who = request.user.name ?? 'Staff';

    const outcome = await prisma.$transaction(async (tx) => {
      await lockInvoice(tx, id);
      const inv = await tx.invoice.findFirst({ where: { id, organizationId: orgId } });
      if (!inv) return { failed: true, status: 404, message: 'Invoice not found' } as const;
      if (inv.voidedAt) return { failed: true, status: 409, message: 'This invoice is void.' } as const;
      if (inv.status === 'draft') return { failed: true, status: 409, message: 'A draft is corrected, not credited.' } as const;
      if (body.amountBdt > inv.totalBdt) return { failed: true, status: 400, message: `Only ৳${inv.totalBdt} is left on the bill to credit.` } as const;
      const newTotal = inv.totalBdt - body.amountBdt;
      const refund = Math.max(0, inv.paidBdt - newTotal);
      if (refund > 0 && !mayRefund) return { failed: true, status: 403, message: `This credit returns ৳${refund} already paid, which needs the refund permission.` } as const;
      if (refund > 0 && !body.refundMethod) return { failed: true, status: 400, message: `This credit returns ৳${refund} already paid: say how it is refunded.` } as const;

      const count = await tx.creditNote.count({ where: { invoiceId: id } });
      let refundPaymentId: string | null = null;
      if (refund > 0) {
        const [shift] = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM "CashierShift"
          WHERE "organizationId" = ${orgId} AND "cashierId" = ${request.user.sub} AND "closedAt" IS NULL
          FOR SHARE`;
        refundPaymentId = (
          await tx.invoicePayment.create({
            data: { invoiceId: id, amountBdt: -refund, method: body.refundMethod!, note: `Refund: ${body.reason}`.slice(0, 200), receivedById: request.user.sub, shiftId: shift?.id ?? null },
          })
        ).id;
      }
      const note = await tx.creditNote.create({
        data: { organizationId: orgId, invoiceId: id, number: `CN-${inv.number}-${count + 1}`, amountBdt: body.amountBdt, reason: body.reason, refundPaymentId, issuedById: request.user.sub, issuedByName: who },
      });
      await tx.invoice.update({ where: { id }, data: { totalBdt: newTotal, creditedBdt: { increment: body.amountBdt } } });
      await resyncInvoice(id, tx);
      return { failed: false, note, refund, number: inv.number } as const;
    });
    if (outcome.failed) return reply.status(outcome.status).send({ error: { message: outcome.message } });
    await prisma.auditLog.create({
      data: {
        organizationId: orgId,
        actorId: request.user.sub,
        actorName: who,
        actorRole: request.user.role,
        action: 'billing.credit_note',
        target: id,
        detail: `${outcome.note.number}: ৳${outcome.note.amountBdt} off ${outcome.number}${outcome.refund ? `, ৳${outcome.refund} refunded by ${body.refundMethod}` : ''}: ${body.reason}`,
      },
    });
    const inv = await prisma.invoice.findUniqueOrThrow({
      where: { id },
      include: { lines: { orderBy: { sortOrder: 'asc' } }, payments: { orderBy: { receivedAt: 'asc' } }, creditNotes: { orderBy: { createdAt: 'asc' } }, patient: { select: { name: true, phone: true } } },
    });
    return reply.status(201).send({ creditNote: { id: outcome.note.id, number: outcome.note.number, amountBdt: outcome.note.amountBdt }, refundedBdt: outcome.refund, invoice: serialize(inv) });
  });

  /* ── Reconciliation and dues ───────────────────────────────────────────── */

  /** What was taken today, split by method — the figure a counter balances against. */
  app.get('/billing/day-end', { preHandler: requirePermission('report:read') }, async (request) => {
    const { date } = request.query as { date?: string };
    const start = date ? new Date(date) : new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);

    const [payments, invoices] = await Promise.all([
      prisma.invoicePayment.findMany({
        where: { receivedAt: { gte: start, lt: end }, invoice: { organizationId: request.user.orgId } },
      }),
      prisma.invoice.findMany({
        where: { organizationId: request.user.orgId, createdAt: { gte: start, lt: end } },
        select: { totalBdt: true, status: true },
      }),
    ]);

    const byMethod: Record<string, number> = {};
    for (const p of payments) byMethod[p.method] = (byMethod[p.method] ?? 0) + p.amountBdt;

    return {
      date: start.toISOString().slice(0, 10),
      collectedBdt: payments.reduce((s, p) => s + p.amountBdt, 0),
      paymentCount: payments.length,
      byMethod,
      invoicedBdt: invoices.filter((i) => i.status !== 'void').reduce((s, i) => s + i.totalBdt, 0),
      invoiceCount: invoices.length,
      voidCount: invoices.filter((i) => i.status === 'void').length,
    };
  });

  /**
   * Outstanding balances. The audit called this out as missing entirely, and it
   * is the number that pays for the software: money already earned, uncollected.
   */
  app.get('/billing/dues', { preHandler: INVOICE_READ }, async (request) => {
    const invoices = await prisma.invoice.findMany({
      where: { organizationId: request.user.orgId, status: { in: ['issued', 'partly_paid'] } },
      include: { patient: { select: { id: true, name: true, phone: true } } },
      orderBy: { createdAt: 'asc' },
      take: 300,
    });
    const rows = invoices.map((i) => ({
      id: i.id,
      number: i.number,
      patient: i.patient,
      totalBdt: i.totalBdt,
      paidBdt: i.paidBdt,
      dueBdt: dueOf(i.totalBdt, i.paidBdt),
      ageDays: Math.floor((Date.now() - i.createdAt.getTime()) / 86_400_000),
      createdAt: i.createdAt.toISOString(),
    }));
    return { totalDueBdt: rows.reduce((s, r) => s + r.dueBdt, 0), count: rows.length, invoices: rows };
  });
}
