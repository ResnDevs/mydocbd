import type { FastifyInstance, FastifyRequest } from 'fastify';
import { Prisma, prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireActiveSubscription } from '../plugins/auth-guard.js';
import { requireAnyPermission, requirePermission } from '../plugins/permissions.js';
import { receiveStockIn, returnStockIn } from '../lib/stock.js';
import { accountsByCode, ensureChart, postEntry } from '../lib/ledger.js';

/**
 * Procurement: suppliers, requisitions, purchase orders, goods receipts and
 * supplier payments.
 *
 * A requisition is approved by someone other than whoever raised it, and fills
 * at most one order. A goods receipt locks its order, refuses more than is
 * still outstanding on any line, puts the stock on the shelf through
 * lib/stock.ts and posts its value to the ledger (Dr medicine and supplies
 * stock, Cr supplier payables) -- all in one transaction, so stock, order and
 * books never disagree. A payment is never more than the order's received
 * value not yet paid, and clears the payable (Dr payables, Cr cash or bank).
 *
 * A return to the supplier takes a named batch received on that order back off
 * the shelf and reverses its value (Dr payables, Cr stock); returned value
 * comes off what is owed, and past what is unpaid it is the supplier's credit.
 * Quotations are recorded against an approved requisition, one per supplier;
 * accepting one makes the draft order and declines the others.
 *
 * A requisition put out to tender has a closing time. Until then its quotes
 * are sealed -- who quoted is shown, what they quoted is not -- and none can be
 * accepted; after it none is taken. The award is made by someone other than
 * whoever recorded the winning quote, and says why if it is not the cheapest.
 *
 * A contract fixes a supplier's price for an item over a span of dates. No
 * order to that supplier -- drafted directly or from a quote -- may price the
 * item above it while it runs, and two contracts for the same supplier and
 * item may not overlap.
 */

const STOCK_ACCOUNT = '1200';
const PAYABLES_ACCOUNT = '2000';
const CASH_ACCOUNT: Record<string, string> = { cash: '1000', bank: '1010', card: '1010', bkash: '1020', nagad: '1020', rocket: '1020' };

const SUPPLIER_READ = [requirePermission('inventory:read'), requireActiveSubscription];
const SUPPLIER_ADMIN = [requirePermission('supplier:administer'), requireActiveSubscription];
const REQUISITION_READ = [requireAnyPermission('requisition:create', 'requisition:approve'), requireActiveSubscription];
/** Orders are read by whoever raises them, receives against them, or pays them. */
const ORDER_READ = [requireAnyPermission('purchaseorder:create', 'goodsreceipt:create', 'ledger:read'), requireActiveSubscription];
const ORDER_WRITE = [requirePermission('purchaseorder:create'), requireActiveSubscription];

const conflict = (message: string) => Object.assign(new Error(message), { statusCode: 409 });
const badRequest = (message: string) => Object.assign(new Error(message), { statusCode: 400 });
const forbidden = (message: string) => Object.assign(new Error(message), { statusCode: 403 });
const notFound = (what: string) => Object.assign(new Error(`${what} not found`), { statusCode: 404 });
const actor = (request: FastifyRequest) => ({ id: request.user.sub, name: request.user.name ?? 'Staff' });
const isUniqueViolation = (err: unknown) => err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';

/** Today in the clinic's own time zone. Pass the transaction when inside one: the pool may hold a single connection. */
async function todayIn(orgId: string, db: Prisma.TransactionClient = prisma) {
  const org = await db.organization.findUnique({ where: { id: orgId }, select: { timezone: true } });
  return new Date(`${new Intl.DateTimeFormat('en-CA', { timeZone: org?.timezone || 'Asia/Dhaka' }).format(new Date())}T00:00:00.000Z`);
}

/** Every item named is this clinic's. */
async function assertItems(orgId: string, itemIds: string[]) {
  const ids = [...new Set(itemIds)];
  if ((await prisma.inventoryItem.count({ where: { id: { in: ids }, organizationId: orgId } })) !== ids.length) throw badRequest("A line names an item this clinic does not stock");
}

const orderInclude = {
  supplier: { select: { id: true, name: true } },
  lines: { include: { item: { select: { id: true, name: true } } } },
  receipts: { include: { lines: true }, orderBy: { receivedAt: 'desc' } },
  payments: { orderBy: { paidAt: 'desc' } },
  returns: { include: { lines: true }, orderBy: { returnedAt: 'desc' } },
} satisfies Prisma.PurchaseOrderInclude;
type OrderRow = Prisma.PurchaseOrderGetPayload<{ include: typeof orderInclude }>;
const serializeOrder = (o: OrderRow) => ({
  id: o.id,
  number: o.seq,
  supplier: o.supplier,
  requisitionId: o.requisitionId,
  status: o.status,
  expectedAt: o.expectedAt?.toISOString() ?? null,
  note: o.note,
  totalBdt: o.totalBdt,
  receivedBdt: o.receivedBdt,
  returnedBdt: o.returnedBdt,
  paidBdt: o.paidBdt,
  outstandingBdt: o.receivedBdt - o.returnedBdt - o.paidBdt,
  createdByName: o.createdByName,
  issuedAt: o.issuedAt?.toISOString() ?? null,
  lines: o.lines.map((l) => ({ id: l.id, item: l.item, quantity: l.quantity, unitCostBdt: l.unitCostBdt, receivedQty: l.receivedQty, returnedQty: l.returnedQty, rejectedQty: l.rejectedQty, remaining: l.quantity - l.receivedQty })),
  receipts: o.receipts.map((r) => ({ id: r.id, valueBdt: r.valueBdt, receivedByName: r.receivedByName, receivedAt: r.receivedAt.toISOString(), lines: r.lines.map((l) => ({ orderLineId: l.orderLineId, quantity: l.quantity, batchNo: l.batchNo, rejectedQty: l.rejectedQty, rejectReason: l.rejectReason })) })),
  payments: o.payments.map((p) => ({ id: p.id, amountBdt: p.amountBdt, method: p.method, reference: p.reference, paidAt: p.paidAt.toISOString(), recordedByName: p.recordedByName })),
  returns: o.returns.map((r) => ({ id: r.id, valueBdt: r.valueBdt, reason: r.reason, returnedByName: r.returnedByName, returnedAt: r.returnedAt.toISOString(), lines: r.lines.map((l) => ({ orderLineId: l.orderLineId, quantity: l.quantity, batchNo: l.batchNo })) })),
});

type OrderLines = Array<{ itemId: string; quantity: number; unitCostBdt: number }>;
/**
 * A draft order inside the caller's transaction. A requisition it fills moves
 * from approved to ordered here, once; a second order for it is refused.
 */
async function createDraftOrder(
  tx: Prisma.TransactionClient,
  orgId: string,
  who: { id: string; name: string },
  o: { supplierId: string; requisitionId: string | null; expectedAt: Date | null; note: string | null; lines: OrderLines },
) {
  const today = await todayIn(orgId, tx);
  const contracts = await tx.supplierContract.findMany({
    where: { organizationId: orgId, supplierId: o.supplierId, itemId: { in: o.lines.map((l) => l.itemId) }, active: true, validFrom: { lte: today }, validTo: { gte: today } },
    include: { item: { select: { name: true } } },
  });
  for (const l of o.lines) {
    const c = contracts.find((x) => x.itemId === l.itemId);
    if (c && l.unitCostBdt > c.unitCostBdt) throw conflict(`The contract price for ${c.item.name} is ${c.unitCostBdt}${c.reference ? ` (${c.reference})` : ''}; this order prices it at ${l.unitCostBdt}`);
  }
  if (o.requisitionId) {
    const filled = await tx.purchaseRequisition.updateMany({ where: { id: o.requisitionId, organizationId: orgId, status: 'approved' }, data: { status: 'ordered' } });
    if (filled.count !== 1) {
      const r = await tx.purchaseRequisition.findFirst({ where: { id: o.requisitionId, organizationId: orgId }, select: { status: true } });
      if (!r) throw notFound('Requisition');
      throw conflict(`This requisition is ${r.status}`);
    }
  }
  return tx.purchaseOrder.create({
    data: {
      organizationId: orgId,
      supplierId: o.supplierId,
      requisitionId: o.requisitionId,
      expectedAt: o.expectedAt,
      note: o.note,
      totalBdt: o.lines.reduce((s, l) => s + l.quantity * l.unitCostBdt, 0),
      createdById: who.id,
      createdByName: who.name,
      lines: { create: o.lines.map((l) => ({ itemId: l.itemId, quantity: l.quantity, unitCostBdt: l.unitCostBdt })) },
    },
    include: orderInclude,
  });
}

const quotationInclude = { supplier: { select: { id: true, name: true } }, lines: { include: { item: { select: { id: true, name: true } } } } } satisfies Prisma.SupplierQuotationInclude;
type QuotationRow = Prisma.SupplierQuotationGetPayload<{ include: typeof quotationInclude }>;
const serializeQuotation = (q: QuotationRow) => ({
  id: q.id,
  requisitionId: q.requisitionId,
  supplier: q.supplier,
  status: q.status,
  totalBdt: q.totalBdt,
  validUntil: q.validUntil?.toISOString() ?? null,
  note: q.note,
  orderId: q.orderId,
  recordedByName: q.recordedByName,
  acceptedByName: q.acceptedByName,
  awardReason: q.awardReason,
  createdAt: q.createdAt.toISOString(),
  lines: q.lines.map((l) => ({ item: l.item, quantity: l.quantity, unitCostBdt: l.unitCostBdt })),
});

const requisitionInclude = { lines: { include: { item: { select: { id: true, name: true } } } }, order: { select: { id: true, seq: true } } } satisfies Prisma.PurchaseRequisitionInclude;
type RequisitionRow = Prisma.PurchaseRequisitionGetPayload<{ include: typeof requisitionInclude }>;
const serializeRequisition = (r: RequisitionRow) => ({
  id: r.id,
  number: r.seq,
  status: r.status,
  note: r.note,
  requestedByName: r.requestedByName,
  decidedByName: r.decidedByName,
  createdAt: r.createdAt.toISOString(),
  quotesDueAt: r.quotesDueAt?.toISOString() ?? null,
  lines: r.lines.map((l) => ({ item: l.item, quantity: l.quantity, note: l.note })),
  order: r.order ? { id: r.order.id, number: r.order.seq } : null,
});

export async function procurementRoutes(app: FastifyInstance) {
  // ---- Suppliers ------------------------------------------------------------

  /**
   * How each supplier has served the clinic over a period, from the orders
   * issued in it: what was ordered, received and sent back, how much of each
   * order arrived, whether the first delivery came by the date the order
   * expected, and the days from issue to first delivery. Figures, not a
   * score: a supplier with two orders and one with two hundred are not ranked
   * against each other here.
   */
  app.get('/procurement/suppliers/performance', { preHandler: SUPPLIER_READ }, async (request) => {
    const q = z.object({ from: z.string().date().optional(), to: z.string().date().optional() }).parse(request.query);
    const to = q.to ? new Date(`${q.to}T23:59:59.999+06:00`) : new Date();
    const from = q.from ? new Date(`${q.from}T00:00:00+06:00`) : new Date(to.getTime() - 365 * 86_400_000);
    const orgId = request.user.orgId;
    const rows = await prisma.$queryRaw<
      Array<{ supplierId: string; name: string; orders: bigint; orderedBdt: bigint; receivedBdt: bigint; returnedBdt: bigint; withDue: bigint; onTime: bigint; delivered: bigint; leadDays: number | null; receivedUnits: bigint; rejectedUnits: bigint }>
    >`
      WITH o AS (
        SELECT po.*, (SELECT MIN(r."receivedAt") FROM "GoodsReceipt" r WHERE r."orderId" = po.id) AS "firstReceipt",
               (SELECT COALESCE(SUM(l."receivedQty"), 0) FROM "PurchaseOrderLine" l WHERE l."orderId" = po.id) AS "receivedUnits",
               (SELECT COALESCE(SUM(l."rejectedQty"), 0) FROM "PurchaseOrderLine" l WHERE l."orderId" = po.id) AS "rejectedUnits"
        FROM "PurchaseOrder" po
        WHERE po."organizationId" = ${orgId} AND po."issuedAt" IS NOT NULL AND po."issuedAt" BETWEEN ${from} AND ${to} AND po.status <> 'cancelled'
      )
      SELECT s.id AS "supplierId", s.name,
             COUNT(o.id) AS orders,
             COALESCE(SUM(o."totalBdt"), 0) AS "orderedBdt",
             COALESCE(SUM(o."receivedBdt"), 0) AS "receivedBdt",
             COALESCE(SUM(o."returnedBdt"), 0) AS "returnedBdt",
             COUNT(o.id) FILTER (WHERE o."expectedAt" IS NOT NULL AND o."firstReceipt" IS NOT NULL) AS "withDue",
             COUNT(o.id) FILTER (WHERE o."expectedAt" IS NOT NULL AND o."firstReceipt" IS NOT NULL AND o."firstReceipt" <= o."expectedAt" + interval '1 day') AS "onTime",
             COUNT(o.id) FILTER (WHERE o."firstReceipt" IS NOT NULL) AS delivered,
             COALESCE(SUM(o."receivedUnits"), 0) AS "receivedUnits",
             COALESCE(SUM(o."rejectedUnits"), 0) AS "rejectedUnits",
             AVG(EXTRACT(EPOCH FROM (o."firstReceipt" - o."issuedAt")) / 86400.0) FILTER (WHERE o."firstReceipt" IS NOT NULL)::float AS "leadDays"
      FROM "Supplier" s JOIN o ON o."supplierId" = s.id
      WHERE s."organizationId" = ${orgId}
      GROUP BY s.id, s.name
      ORDER BY s.name`;
    const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);
    return {
      from: from.toISOString(),
      to: to.toISOString(),
      suppliers: rows.map((r) => {
        const ordered = Number(r.orderedBdt);
        const received = Number(r.receivedBdt);
        return {
          supplierId: r.supplierId,
          name: r.name,
          orders: Number(r.orders),
          orderedBdt: ordered,
          receivedBdt: received,
          returnedBdt: Number(r.returnedBdt),
          fillRatePct: pct(received, ordered),
          returnRatePct: pct(Number(r.returnedBdt), received),
          // Of every unit this supplier put at the door, how many were refused there.
          rejectedUnits: Number(r.rejectedUnits),
          rejectionRatePct: pct(Number(r.rejectedUnits), Number(r.receivedUnits) + Number(r.rejectedUnits)),
          onTimePct: pct(Number(r.onTime), Number(r.withDue)),
          ordersWithDueDate: Number(r.withDue),
          delivered: Number(r.delivered),
          averageLeadDays: r.leadDays === null ? null : Math.round(r.leadDays * 10) / 10,
        };
      }),
    };
  });

  app.get('/procurement/suppliers', { preHandler: SUPPLIER_READ }, async (request) => {
    const rows = await prisma.supplier.findMany({ where: { organizationId: request.user.orgId }, orderBy: { name: 'asc' } });
    return { suppliers: rows.map((s) => ({ id: s.id, name: s.name, contactPerson: s.contactPerson, phone: s.phone, email: s.email, address: s.address, active: s.active })) };
  });

  const supplierBody = z.object({
    name: z.string().trim().min(2).max(120),
    contactPerson: z.string().trim().max(120).optional().nullable(),
    phone: z.string().trim().max(20).optional().nullable(),
    email: z.string().trim().email().max(120).optional().nullable(),
    address: z.string().trim().max(300).optional().nullable(),
  });

  app.post('/procurement/suppliers', { preHandler: SUPPLIER_ADMIN }, async (request, reply) => {
    const body = supplierBody.parse(request.body);
    try {
      const s = await prisma.supplier.create({ data: { organizationId: request.user.orgId, ...body } });
      return reply.status(201).send({ id: s.id, name: s.name, active: s.active });
    } catch (err) {
      if (isUniqueViolation(err)) throw conflict(`${body.name} is already a supplier`);
      throw err;
    }
  });

  app.patch('/procurement/suppliers/:id', { preHandler: SUPPLIER_ADMIN }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = supplierBody.partial().extend({ active: z.boolean().optional() }).parse(request.body);
    const existing = await prisma.supplier.findFirst({ where: { id, organizationId: request.user.orgId }, select: { id: true } });
    if (!existing) throw notFound('Supplier');
    const s = await prisma.supplier.update({ where: { id: existing.id }, data: body });
    return { id: s.id, name: s.name, active: s.active };
  });

  // ---- Requisitions ---------------------------------------------------------

  app.get('/procurement/requisitions', { preHandler: REQUISITION_READ }, async (request) => {
    const q = z.object({ status: z.enum(['pending', 'approved', 'rejected', 'ordered']).optional() }).parse(request.query);
    const rows = await prisma.purchaseRequisition.findMany({
      where: { organizationId: request.user.orgId, ...(q.status && { status: q.status }) },
      include: requisitionInclude,
      orderBy: { seq: 'desc' },
      take: 200,
    });
    return { requisitions: rows.map(serializeRequisition) };
  });

  app.post('/procurement/requisitions', { preHandler: [requirePermission('requisition:create'), requireActiveSubscription] }, async (request, reply) => {
    const body = z
      .object({
        note: z.string().trim().max(500).optional().nullable(),
        lines: z.array(z.object({ itemId: z.string().min(1), quantity: z.number().int().min(1).max(1_000_000), note: z.string().trim().max(200).optional().nullable() })).min(1).max(100),
      })
      .parse(request.body);
    await assertItems(request.user.orgId, body.lines.map((l) => l.itemId));
    const who = actor(request);
    const r = await prisma.purchaseRequisition.create({
      data: {
        organizationId: request.user.orgId,
        note: body.note ?? null,
        requestedById: who.id,
        requestedByName: who.name,
        lines: { create: body.lines.map((l) => ({ itemId: l.itemId, quantity: l.quantity, note: l.note ?? null })) },
      },
      include: requisitionInclude,
    });
    return reply.status(201).send(serializeRequisition(r));
  });

  /** Approve or reject a pending requisition; never one's own. */
  const decide = async (request: FastifyRequest, orgId: string, decision: 'approved' | 'rejected') => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const r = await prisma.purchaseRequisition.findFirst({ where: { id, organizationId: orgId }, select: { requestedById: true, status: true } });
    if (!r) throw notFound('Requisition');
    if (r.requestedById === request.user.sub) throw forbidden('You raised this requisition; someone else must decide it');
    const who = actor(request);
    const moved = await prisma.purchaseRequisition.updateMany({
      where: { id, organizationId: orgId, status: 'pending' },
      data: { status: decision, decidedById: who.id, decidedByName: who.name, decidedAt: new Date() },
    });
    if (moved.count !== 1) throw conflict(`This requisition is ${r.status}`);
    return serializeRequisition(await prisma.purchaseRequisition.findUniqueOrThrow({ where: { id }, include: requisitionInclude }));
  };
  app.post('/procurement/requisitions/:id/approve', { preHandler: [requirePermission('requisition:approve'), requireActiveSubscription] }, (request) =>
    decide(request, request.user.orgId, 'approved'),
  );
  app.post('/procurement/requisitions/:id/reject', { preHandler: [requirePermission('requisition:approve'), requireActiveSubscription] }, (request) =>
    decide(request, request.user.orgId, 'rejected'),
  );

  // ---- Purchase orders ------------------------------------------------------

  app.get('/procurement/orders', { preHandler: ORDER_READ }, async (request) => {
    const q = z.object({ status: z.enum(['draft', 'issued', 'partially_received', 'received', 'cancelled']).optional(), supplierId: z.string().optional() }).parse(request.query);
    const rows = await prisma.purchaseOrder.findMany({
      where: { organizationId: request.user.orgId, ...(q.status && { status: q.status }), ...(q.supplierId && { supplierId: q.supplierId }) },
      include: orderInclude,
      orderBy: { seq: 'desc' },
      take: 200,
    });
    return { orders: rows.map(serializeOrder) };
  });

  app.get('/procurement/orders/:id', { preHandler: ORDER_READ }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const o = await prisma.purchaseOrder.findFirst({ where: { id, organizationId: request.user.orgId }, include: orderInclude });
    if (!o) throw notFound('Purchase order');
    return serializeOrder(o);
  });

  /** A draft order: from an approved requisition (which it then fills), or directly. */
  app.post('/procurement/orders', { preHandler: ORDER_WRITE }, async (request, reply) => {
    const body = z
      .object({
        supplierId: z.string().min(1),
        requisitionId: z.string().min(1).optional().nullable(),
        expectedAt: z.string().datetime().optional().nullable(),
        note: z.string().trim().max(500).optional().nullable(),
        lines: z.array(z.object({ itemId: z.string().min(1), quantity: z.number().int().min(1).max(1_000_000), unitCostBdt: z.number().int().min(0).max(10_000_000) })).min(1).max(100),
      })
      .parse(request.body);
    const orgId = request.user.orgId;
    const supplier = await prisma.supplier.findFirst({ where: { id: body.supplierId, organizationId: orgId, active: true }, select: { id: true } });
    if (!supplier) throw notFound('Supplier');
    await assertItems(orgId, body.lines.map((l) => l.itemId));
    const who = actor(request);
    try {
      const o = await prisma.$transaction((tx) =>
        createDraftOrder(tx, orgId, who, {
          supplierId: supplier.id,
          requisitionId: body.requisitionId ?? null,
          expectedAt: body.expectedAt ? new Date(body.expectedAt) : null,
          note: body.note ?? null,
          lines: body.lines,
        }),
      );
      return reply.status(201).send(serializeOrder(o));
    } catch (err) {
      if (isUniqueViolation(err)) throw conflict('That requisition already has an order');
      throw err;
    }
  });

  app.post('/procurement/orders/:id/issue', { preHandler: ORDER_WRITE }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const moved = await prisma.purchaseOrder.updateMany({ where: { id, organizationId: request.user.orgId, status: 'draft' }, data: { status: 'issued', issuedAt: new Date() } });
    if (moved.count !== 1) {
      const o = await prisma.purchaseOrder.findFirst({ where: { id, organizationId: request.user.orgId }, select: { status: true } });
      if (!o) throw notFound('Purchase order');
      throw conflict(`This order is ${o.status}`);
    }
    return serializeOrder(await prisma.purchaseOrder.findUniqueOrThrow({ where: { id }, include: orderInclude }));
  });

  /** Cancel an order nothing has been received against. Its requisition is free to be ordered again. */
  app.post('/procurement/orders/:id/cancel', { preHandler: ORDER_WRITE }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const orgId = request.user.orgId;
    const o = await prisma.$transaction(async (tx) => {
      const moved = await tx.purchaseOrder.updateMany({ where: { id, organizationId: orgId, status: { in: ['draft', 'issued'] }, receivedBdt: 0 }, data: { status: 'cancelled' } });
      if (moved.count !== 1) {
        const current = await tx.purchaseOrder.findFirst({ where: { id, organizationId: orgId }, select: { status: true } });
        if (!current) throw notFound('Purchase order');
        throw conflict(`This order is ${current.status.replace('_', ' ')}; only an order with nothing received can be cancelled`);
      }
      const cancelled = await tx.purchaseOrder.findUniqueOrThrow({ where: { id } });
      if (cancelled.requisitionId) {
        await tx.purchaseRequisition.update({ where: { id: cancelled.requisitionId }, data: { status: 'approved' } });
        await tx.purchaseOrder.update({ where: { id }, data: { requisitionId: null } });
        // The requisition is open again, and so is the choice between its quotes.
        await tx.supplierQuotation.updateMany({ where: { requisitionId: cancelled.requisitionId, status: { in: ['accepted', 'declined'] } }, data: { status: 'received', orderId: null } });
      }
      return tx.purchaseOrder.findUniqueOrThrow({ where: { id }, include: orderInclude });
    });
    return serializeOrder(o);
  });

  /** Receive goods against an issued order: stock, order and ledger in one transaction. */
  app.post('/procurement/orders/:id/receipts', { preHandler: [requirePermission('goodsreceipt:create'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({
        note: z.string().trim().max(500).optional().nullable(),
        lines: z
          .array(
            z
              .object({
                orderLineId: z.string().min(1),
                /** Accepted: what goes on the shelf and is owed for. */
                quantity: z.number().int().min(0).max(1_000_000),
                batchNo: z.string().trim().min(1).max(60),
                expiresAt: z.string().datetime().optional().nullable(),
                /** Delivered and refused at the door, with why. */
                rejectedQty: z.number().int().min(0).max(1_000_000).default(0),
                rejectReason: z.string().trim().max(200).optional().nullable(),
              })
              .refine((l) => l.quantity + l.rejectedQty > 0, 'A receipt line accepts or rejects at least one unit')
              .refine((l) => l.rejectedQty === 0 || (l.rejectReason ?? '').trim().length >= 3, 'Say why the goods were rejected'),
          )
          .min(1)
          .max(100),
      })
      .parse(request.body);
    const orgId = request.user.orgId;
    const who = actor(request);
    const entryDate = await todayIn(orgId);
    const receipt = await prisma.$transaction(
      async (tx) => {
        // The order's row lock: two receipts at once cannot both take what is left on a line.
        // (The stock layer scopes each item to the clinic as well; either refuses another clinic's order.)
        await tx.$executeRaw`SELECT 1 FROM "PurchaseOrder" WHERE "id" = ${id} AND "organizationId" = ${orgId} FOR UPDATE`;
        const order = await tx.purchaseOrder.findFirst({ where: { id, organizationId: orgId }, include: { lines: true, supplier: { select: { name: true } } } });
        if (!order) throw notFound('Purchase order');
        if (order.status !== 'issued' && order.status !== 'partially_received') throw conflict(`This order is ${order.status.replace('_', ' ')}`);
        const byId = new Map(order.lines.map((l) => [l.id, l]));
        const wanted = new Map<string, number>();
        for (const l of body.lines) {
          if (!byId.has(l.orderLineId)) throw badRequest('A receipt line is not on this order');
          wanted.set(l.orderLineId, (wanted.get(l.orderLineId) ?? 0) + l.quantity);
        }
        for (const [lineId, qty] of wanted) {
          const line = byId.get(lineId)!;
          if (qty > line.quantity - line.receivedQty) throw conflict(`Only ${line.quantity - line.receivedQty} remain to be received on a line`);
        }
        // Goods-in inspection. Only what was accepted reaches the shelf, the
        // order's received count and what is owed. What was refused at the
        // door is recorded on the order line -- it is the supplier's record,
        // and shows in their performance -- and is still to be delivered.
        const rejected = new Map<string, number>();
        for (const l of body.lines) if (l.rejectedQty > 0) rejected.set(l.orderLineId, (rejected.get(l.orderLineId) ?? 0) + l.rejectedQty);
        let value = 0;
        for (const l of body.lines) {
          if (l.quantity === 0) continue;
          const line = byId.get(l.orderLineId)!;
          await receiveStockIn(
            tx,
            orgId,
            line.itemId,
            { batchNo: l.batchNo, expiresAt: l.expiresAt ? new Date(l.expiresAt) : null, quantity: l.quantity, supplier: order.supplier.name, unitCostBdt: line.unitCostBdt },
            { refType: 'purchaseOrder', refId: order.id, actorId: who.id, note: `PO ${order.seq}` },
          );
          value += l.quantity * line.unitCostBdt;
        }
        for (const [lineId, qty] of wanted) await tx.purchaseOrderLine.update({ where: { id: lineId }, data: { receivedQty: { increment: qty } } });
        for (const [lineId, qty] of rejected) await tx.purchaseOrderLine.update({ where: { id: lineId }, data: { rejectedQty: { increment: qty } } });
        const lines = await tx.purchaseOrderLine.findMany({ where: { orderId: id }, select: { quantity: true, receivedQty: true } });
        await tx.purchaseOrder.update({
          where: { id },
          // A delivery refused whole received nothing: the order is where it was.
          data: { receivedBdt: { increment: value }, status: lines.every((l) => l.receivedQty >= l.quantity) ? 'received' : lines.some((l) => l.receivedQty > 0) ? 'partially_received' : order.status },
        });
        const created = await tx.goodsReceipt.create({
          data: {
            organizationId: orgId,
            orderId: id,
            valueBdt: value,
            note: body.note ?? null,
            receivedById: who.id,
            receivedByName: who.name,
            lines: { create: body.lines.map((l) => ({ orderLineId: l.orderLineId, quantity: l.quantity, batchNo: l.batchNo, expiresAt: l.expiresAt ? new Date(l.expiresAt) : null, rejectedQty: l.rejectedQty, rejectReason: l.rejectedQty > 0 ? (l.rejectReason ?? '').trim() : null })) },
          },
        });
        if (value > 0) {
          await ensureChart(orgId, tx);
          const account = await accountsByCode(tx, orgId, [STOCK_ACCOUNT, PAYABLES_ACCOUNT]);
          await postEntry(
            tx,
            orgId,
            {
              entryDate,
              memo: `Goods received on PO ${order.seq} from ${order.supplier.name}`,
              source: 'goodsReceipt',
              sourceRef: created.id,
              lines: [
                { accountId: account[STOCK_ACCOUNT]!, debitBdt: value, creditBdt: 0 },
                { accountId: account[PAYABLES_ACCOUNT]!, debitBdt: 0, creditBdt: value },
              ],
            },
            who,
          );
        }
        return created;
      },
      { timeout: 30_000 },
    );
    return reply.status(201).send({ receiptId: receipt.id, valueBdt: receipt.valueBdt, order: serializeOrder(await prisma.purchaseOrder.findUniqueOrThrow({ where: { id }, include: orderInclude })) });
  });

  /** Pay a supplier against an order: never more than its received value not yet paid. */
  app.post('/procurement/orders/:id/payments', { preHandler: [requirePermission('ledger:post'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({ amountBdt: z.number().int().min(1).max(100_000_000), method: z.enum(['cash', 'bank', 'card', 'bkash', 'nagad', 'rocket']), reference: z.string().trim().max(120).optional().nullable() })
      .parse(request.body);
    const orgId = request.user.orgId;
    const who = actor(request);
    const entryDate = await todayIn(orgId);
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "PurchaseOrder" WHERE "id" = ${id} AND "organizationId" = ${orgId} FOR UPDATE`;
      const order = await tx.purchaseOrder.findFirst({ where: { id, organizationId: orgId }, include: { supplier: { select: { name: true } } } });
      if (!order) throw notFound('Purchase order');
      const outstanding = order.receivedBdt - order.returnedBdt - order.paidBdt;
      if (body.amountBdt > outstanding) throw conflict(`Only ${Math.max(0, outstanding)} is owed on this order`);
      const payment = await tx.supplierPayment.create({
        data: { organizationId: orgId, orderId: id, amountBdt: body.amountBdt, method: body.method, reference: body.reference ?? null, recordedById: who.id, recordedByName: who.name },
      });
      await tx.purchaseOrder.update({ where: { id }, data: { paidBdt: { increment: body.amountBdt } } });
      await ensureChart(orgId, tx);
      const cash = CASH_ACCOUNT[body.method]!;
      const account = await accountsByCode(tx, orgId, [PAYABLES_ACCOUNT, cash]);
      await postEntry(
        tx,
        orgId,
        {
          entryDate,
          memo: `Payment to ${order.supplier.name} on PO ${order.seq} (${body.method})`,
          source: 'supplierPayment',
          sourceRef: payment.id,
          lines: [
            { accountId: account[PAYABLES_ACCOUNT]!, debitBdt: body.amountBdt, creditBdt: 0 },
            { accountId: account[cash]!, debitBdt: 0, creditBdt: body.amountBdt },
          ],
        },
        who,
      );
    });
    return reply.status(201).send(serializeOrder(await prisma.purchaseOrder.findUniqueOrThrow({ where: { id }, include: orderInclude })));
  });

  /** Send goods back to the supplier from batches this order delivered. */
  app.post('/procurement/orders/:id/returns', { preHandler: [requirePermission('goodsreceipt:create'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({
        reason: z.string().trim().min(3).max(500),
        lines: z.array(z.object({ orderLineId: z.string().min(1), quantity: z.number().int().min(1).max(1_000_000), batchNo: z.string().trim().min(1).max(60) })).min(1).max(100),
      })
      .parse(request.body);
    const orgId = request.user.orgId;
    const who = actor(request);
    const entryDate = await todayIn(orgId);
    const created = await prisma.$transaction(
      async (tx) => {
        // The order's lock: two returns at once cannot both send back the last of a line.
        await tx.$executeRaw`SELECT 1 FROM "PurchaseOrder" WHERE "id" = ${id} AND "organizationId" = ${orgId} FOR UPDATE`;
        const order = await tx.purchaseOrder.findFirst({ where: { id, organizationId: orgId }, include: { lines: { include: { receiptLines: { select: { batchNo: true } } } }, supplier: { select: { name: true } } } });
        if (!order) throw notFound('Purchase order');
        const byId = new Map(order.lines.map((l) => [l.id, l]));
        const wanted = new Map<string, number>();
        for (const l of body.lines) {
          const line = byId.get(l.orderLineId);
          if (!line) throw badRequest('A return line is not on this order');
          // Only what this supplier delivered on this line goes back against it.
          if (!line.receiptLines.some((r) => r.batchNo === l.batchNo)) throw conflict(`Batch ${l.batchNo} was not received on this order`);
          wanted.set(l.orderLineId, (wanted.get(l.orderLineId) ?? 0) + l.quantity);
        }
        for (const [lineId, qty] of wanted) {
          const line = byId.get(lineId)!;
          if (qty > line.receivedQty - line.returnedQty) throw conflict(`Only ${line.receivedQty - line.returnedQty} received on a line can be returned`);
        }
        let value = 0;
        for (const l of body.lines) {
          const line = byId.get(l.orderLineId)!;
          await returnStockIn(tx, orgId, line.itemId, l.batchNo, l.quantity, { refType: 'purchaseOrder', refId: order.id, actorId: who.id, note: `Return on PO ${order.seq}: ${body.reason}` });
          value += l.quantity * line.unitCostBdt;
        }
        for (const [lineId, qty] of wanted) await tx.purchaseOrderLine.update({ where: { id: lineId }, data: { returnedQty: { increment: qty } } });
        await tx.purchaseOrder.update({ where: { id }, data: { returnedBdt: { increment: value } } });
        const ret = await tx.purchaseReturn.create({
          data: {
            organizationId: orgId,
            orderId: id,
            valueBdt: value,
            reason: body.reason,
            returnedById: who.id,
            returnedByName: who.name,
            lines: { create: body.lines.map((l) => ({ orderLineId: l.orderLineId, quantity: l.quantity, batchNo: l.batchNo })) },
          },
        });
        if (value > 0) {
          await ensureChart(orgId, tx);
          const account = await accountsByCode(tx, orgId, [STOCK_ACCOUNT, PAYABLES_ACCOUNT]);
          await postEntry(
            tx,
            orgId,
            {
              entryDate,
              memo: `Returned to ${order.supplier.name} on PO ${order.seq}: ${body.reason}`,
              source: 'purchaseReturn',
              sourceRef: ret.id,
              lines: [
                { accountId: account[PAYABLES_ACCOUNT]!, debitBdt: value, creditBdt: 0 },
                { accountId: account[STOCK_ACCOUNT]!, debitBdt: 0, creditBdt: value },
              ],
            },
            who,
          );
        }
        return ret;
      },
      { timeout: 30_000 },
    );
    return reply.status(201).send({ returnId: created.id, valueBdt: created.valueBdt, order: serializeOrder(await prisma.purchaseOrder.findUniqueOrThrow({ where: { id }, include: orderInclude })) });
  });

  // ---- Contracts ------------------------------------------------------------

  const serializeContract = (c: { id: string; supplier: { id: string; name: string }; item: { id: string; name: string }; unitCostBdt: number; validFrom: Date; validTo: Date; reference: string | null; active: boolean; createdByName: string }) => ({
    id: c.id,
    supplier: c.supplier,
    item: c.item,
    unitCostBdt: c.unitCostBdt,
    validFrom: c.validFrom.toISOString().slice(0, 10),
    validTo: c.validTo.toISOString().slice(0, 10),
    reference: c.reference,
    active: c.active,
    createdByName: c.createdByName,
  });
  const contractInclude = { supplier: { select: { id: true, name: true } }, item: { select: { id: true, name: true } } } as const;

  app.get('/procurement/contracts', { preHandler: [requireAnyPermission('supplier:administer', 'purchaseorder:create', 'ledger:read'), requireActiveSubscription] }, async (request) => {
    const q = z.object({ supplierId: z.string().min(1).optional(), itemId: z.string().min(1).optional() }).parse(request.query);
    const rows = await prisma.supplierContract.findMany({
      where: { organizationId: request.user.orgId, ...(q.supplierId && { supplierId: q.supplierId }), ...(q.itemId && { itemId: q.itemId }) },
      include: contractInclude,
      orderBy: [{ active: 'desc' }, { validTo: 'desc' }],
      take: 500,
    });
    return { contracts: rows.map(serializeContract) };
  });

  /** Agree a price with a supplier for an item over a span of dates; not overlapping another running contract. */
  app.post('/procurement/contracts', { preHandler: SUPPLIER_ADMIN }, async (request, reply) => {
    const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
    const body = z
      .object({ supplierId: z.string().min(1), itemId: z.string().min(1), unitCostBdt: z.number().int().min(0).max(10_000_000), validFrom: day, validTo: day, reference: z.string().trim().max(80).optional().nullable() })
      .refine((x) => x.validTo >= x.validFrom, 'The contract ends before it starts')
      .parse(request.body);
    const orgId = request.user.orgId;
    const supplier = await prisma.supplier.findFirst({ where: { id: body.supplierId, organizationId: orgId }, select: { id: true } });
    if (!supplier) throw notFound('Supplier');
    await assertItems(orgId, [body.itemId]);
    const [from, to] = [new Date(`${body.validFrom}T00:00:00.000Z`), new Date(`${body.validTo}T00:00:00.000Z`)];
    const who = actor(request);
    const c = await prisma.$transaction(async (tx) => {
      // Serialise contracts for one supplier and item, so two cannot overlap by arriving together.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`contract:${supplier.id}:${body.itemId}`}))`;
      const clash = await tx.supplierContract.findFirst({ where: { organizationId: orgId, supplierId: supplier.id, itemId: body.itemId, active: true, validFrom: { lte: to }, validTo: { gte: from } }, select: { validFrom: true, validTo: true } });
      if (clash) throw conflict(`A contract for this item already runs ${clash.validFrom.toISOString().slice(0, 10)} to ${clash.validTo.toISOString().slice(0, 10)}`);
      return tx.supplierContract.create({
        data: { organizationId: orgId, supplierId: supplier.id, itemId: body.itemId, unitCostBdt: body.unitCostBdt, validFrom: from, validTo: to, reference: body.reference ?? null, createdById: who.id, createdByName: who.name },
        include: contractInclude,
      });
    });
    return reply.status(201).send(serializeContract(c));
  });

  /** End a contract early: orders are no longer held to its price. */
  app.post('/procurement/contracts/:id/end', { preHandler: SUPPLIER_ADMIN }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const moved = await prisma.supplierContract.updateMany({ where: { id, organizationId: request.user.orgId, active: true }, data: { active: false } });
    if (moved.count !== 1) {
      if (!(await prisma.supplierContract.findFirst({ where: { id, organizationId: request.user.orgId }, select: { id: true } }))) throw notFound('Contract');
      throw conflict('This contract has already ended');
    }
    return serializeContract(await prisma.supplierContract.findUniqueOrThrow({ where: { id }, include: contractInclude }));
  });

  // ---- Quotations -----------------------------------------------------------

  /** A supplier's quote for an approved requisition: some or all of its items, at the supplier's price. */
  app.post('/procurement/requisitions/:id/quotations', { preHandler: ORDER_WRITE }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({
        supplierId: z.string().min(1),
        validUntil: z.string().datetime().optional().nullable(),
        note: z.string().trim().max(500).optional().nullable(),
        lines: z.array(z.object({ itemId: z.string().min(1), quantity: z.number().int().min(1).max(1_000_000), unitCostBdt: z.number().int().min(0).max(10_000_000) })).min(1).max(100),
      })
      .parse(request.body);
    const orgId = request.user.orgId;
    const r = await prisma.purchaseRequisition.findFirst({ where: { id, organizationId: orgId }, select: { id: true, status: true, quotesDueAt: true, lines: { select: { itemId: true } } } });
    if (!r) throw notFound('Requisition');
    if (r.status !== 'approved') throw conflict(`Quotes are taken for an approved requisition; this one is ${r.status}`);
    if (r.quotesDueAt && r.quotesDueAt <= new Date()) throw conflict('This tender has closed; no more quotes are taken');
    const asked = new Set(r.lines.map((l) => l.itemId));
    if (body.lines.some((l) => !asked.has(l.itemId))) throw badRequest('A quoted item is not on the requisition');
    if (new Set(body.lines.map((l) => l.itemId)).size !== body.lines.length) throw badRequest('An item is quoted twice');
    const supplier = await prisma.supplier.findFirst({ where: { id: body.supplierId, organizationId: orgId, active: true }, select: { id: true } });
    if (!supplier) throw notFound('Supplier');
    const who = actor(request);
    try {
      const q = await prisma.supplierQuotation.create({
        data: {
          organizationId: orgId,
          requisitionId: r.id,
          supplierId: supplier.id,
          totalBdt: body.lines.reduce((s, l) => s + l.quantity * l.unitCostBdt, 0),
          validUntil: body.validUntil ? new Date(body.validUntil) : null,
          note: body.note ?? null,
          recordedById: who.id,
          recordedByName: who.name,
          lines: { create: body.lines.map((l) => ({ itemId: l.itemId, quantity: l.quantity, unitCostBdt: l.unitCostBdt })) },
        },
        include: quotationInclude,
      });
      return reply.status(201).send(serializeQuotation(q));
    } catch (err) {
      if (isUniqueViolation(err)) throw conflict('This supplier has already quoted for this requisition');
      throw err;
    }
  });

  /** Put an approved requisition out to tender: quotes sealed until the closing time, none after it. */
  app.post('/procurement/requisitions/:id/tender', { preHandler: ORDER_WRITE }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const { quotesDueAt } = z.object({ quotesDueAt: z.string().datetime() }).parse(request.body);
    const due = new Date(quotesDueAt);
    if (due <= new Date()) throw badRequest('The tender must close in the future');
    // Only before any quote is in: sealing afterwards would hide what has been seen.
    const moved = await prisma.purchaseRequisition.updateMany({ where: { id, organizationId: request.user.orgId, status: 'approved', quotesDueAt: null, quotations: { none: {} } }, data: { quotesDueAt: due } });
    if (moved.count !== 1) {
      const r = await prisma.purchaseRequisition.findFirst({ where: { id, organizationId: request.user.orgId }, select: { status: true, quotesDueAt: true } });
      if (!r) throw notFound('Requisition');
      throw conflict(r.quotesDueAt ? 'This requisition is already out to tender' : r.status !== 'approved' ? `This requisition is ${r.status}` : 'Quotes have already been taken openly for this requisition');
    }
    return serializeRequisition(await prisma.purchaseRequisition.findUniqueOrThrow({ where: { id }, include: requisitionInclude }));
  });

  /** The quotes for a requisition, cheapest first, with what each leaves out. */
  app.get('/procurement/requisitions/:id/quotations', { preHandler: ORDER_READ }, async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const r = await prisma.purchaseRequisition.findFirst({ where: { id, organizationId: request.user.orgId }, select: { id: true, quotesDueAt: true, lines: { select: { itemId: true } } } });
    if (!r) throw notFound('Requisition');
    const rows = await prisma.supplierQuotation.findMany({ where: { requisitionId: r.id, organizationId: request.user.orgId }, include: quotationInclude, orderBy: { totalBdt: 'asc' } });
    const asked = r.lines.map((l) => l.itemId);
    if (r.quotesDueAt && r.quotesDueAt > new Date()) {
      // Sealed: who has quoted, in the order they did, and nothing of what.
      return {
        sealedUntil: r.quotesDueAt.toISOString(),
        quotations: [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()).map((q) => ({ id: q.id, supplier: q.supplier, status: q.status, createdAt: q.createdAt.toISOString(), sealed: true })),
      };
    }
    return {
      sealedUntil: null,
      quotations: rows.map((q) => {
        const quoted = new Set(q.lines.map((l) => l.item.id));
        return { ...serializeQuotation(q), missingItemIds: asked.filter((i) => !quoted.has(i)) };
      }),
    };
  });

  /** Accept a quote: it becomes the requisition's draft order, and the other quotes are declined. */
  app.post('/procurement/quotations/:id/accept', { preHandler: ORDER_WRITE }, async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const { reason } = z.object({ reason: z.string().trim().min(10).max(500).optional().nullable() }).parse(request.body ?? {});
    const orgId = request.user.orgId;
    const who = actor(request);
    try {
      const o = await prisma.$transaction(async (tx) => {
        const q = await tx.supplierQuotation.findFirst({ where: { id, organizationId: orgId }, include: { lines: true, supplier: { select: { active: true } } } });
        if (!q) throw notFound('Quotation');
        // The requisition claim below refuses a second order anyway; this says why.
        if (q.status !== 'received') throw conflict(`This quotation is ${q.status}`);
        if (q.validUntil && q.validUntil < new Date()) throw conflict('This quotation has lapsed');
        if (!q.supplier.active) throw conflict('This supplier is no longer active');
        const requisition = await tx.purchaseRequisition.findUniqueOrThrow({ where: { id: q.requisitionId }, select: { quotesDueAt: true } });
        if (requisition.quotesDueAt) {
          if (requisition.quotesDueAt > new Date()) throw conflict('This tender is sealed until it closes');
          if (q.recordedById === who.id) throw forbidden('You recorded this quote; someone else must award it');
          const cheaper = await tx.supplierQuotation.count({ where: { requisitionId: q.requisitionId, status: 'received', totalBdt: { lt: q.totalBdt }, OR: [{ validUntil: null }, { validUntil: { gte: new Date() } }] } });
          if (cheaper > 0 && !reason) throw badRequest('This is not the cheapest quote; say why it is chosen');
        }
        // The requisition claim inside makes a second acceptance, of this quote or another, refuse.
        const order = await createDraftOrder(tx, orgId, who, { supplierId: q.supplierId, requisitionId: q.requisitionId, expectedAt: null, note: q.note ?? `From quotation`, lines: q.lines });
        await tx.supplierQuotation.update({ where: { id: q.id }, data: { status: 'accepted', orderId: order.id, acceptedById: who.id, acceptedByName: who.name, awardReason: reason ?? null } });
        await tx.supplierQuotation.updateMany({ where: { requisitionId: q.requisitionId, id: { not: q.id }, status: 'received' }, data: { status: 'declined' } });
        return order;
      });
      return reply.status(201).send(serializeOrder(o));
    } catch (err) {
      if (isUniqueViolation(err)) throw conflict('That requisition already has an order');
      throw err;
    }
  });

  /** What is owed to whom: received value not yet paid, by supplier. */
  app.get('/procurement/payables', { preHandler: [requireAnyPermission('ledger:read', 'purchaseorder:create'), requireActiveSubscription] }, async (request) => {
    const rows = await prisma.purchaseOrder.findMany({
      where: { organizationId: request.user.orgId, status: { not: 'cancelled' } },
      select: { id: true, seq: true, receivedBdt: true, returnedBdt: true, paidBdt: true, supplier: { select: { id: true, name: true } }, receipts: { select: { receivedAt: true }, orderBy: { receivedAt: 'asc' }, take: 1 } },
    });
    const bySupplier = new Map<string, { supplier: { id: string; name: string }; receivedBdt: number; returnedBdt: number; paidBdt: number; orders: Array<{ id: string; number: number; outstandingBdt: number; since: string | null }> }>();
    for (const o of rows) {
      const owed = o.receivedBdt - o.returnedBdt - o.paidBdt;
      const s = bySupplier.get(o.supplier.id) ?? { supplier: o.supplier, receivedBdt: 0, returnedBdt: 0, paidBdt: 0, orders: [] };
      s.receivedBdt += o.receivedBdt;
      s.returnedBdt += o.returnedBdt;
      s.paidBdt += o.paidBdt;
      // A credit (returned after paying) is shown against its order too.
      if (owed !== 0) s.orders.push({ id: o.id, number: o.seq, outstandingBdt: owed, since: o.receipts[0]?.receivedAt.toISOString() ?? null });
      bySupplier.set(o.supplier.id, s);
    }
    const suppliers = [...bySupplier.values()].map((s) => ({ ...s, outstandingBdt: s.receivedBdt - s.returnedBdt - s.paidBdt })).filter((s) => s.outstandingBdt !== 0 || s.receivedBdt > 0);
    suppliers.sort((a, b) => b.outstandingBdt - a.outstandingBdt);
    return { suppliers, totalOutstandingBdt: suppliers.reduce((t, s) => t + s.outstandingBdt, 0) };
  });
}
