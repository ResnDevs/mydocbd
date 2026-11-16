import { prisma, type Prisma } from '@connected-care/db';

/**
 * Every change to a stock level goes through here.
 *
 * Each one runs under the item's row lock and writes a StockMovement with the
 * balance it leaves, so the last movement's balanceAfter is the item's quantity
 * and a count that disagrees with the shelf can be traced to who moved what.
 *
 * Batches carry expiry. Dispensing takes from the batch that expires first and
 * never from one that has expired; stock with no batch -- what was on the shelf
 * before batches existed, or a count found more than the batches account for --
 * is used after them. Expired stock leaves only by being written off.
 */

type Tx = Prisma.TransactionClient;
export type StockRef = { refType?: string; refId?: string; note?: string; actorId?: string };

const notFound = () => Object.assign(new Error('Item not found'), { statusCode: 404 });

async function lockItem(tx: Tx, orgId: string, itemId: string) {
  await tx.$executeRaw`SELECT 1 FROM "InventoryItem" WHERE "id" = ${itemId} FOR UPDATE`;
  const item = await tx.inventoryItem.findFirst({ where: { id: itemId, organizationId: orgId } });
  if (!item) throw notFound();
  return item;
}

/** Applies `delta` to the item and writes the movement. Returns the new balance. */
async function record(
  tx: Tx,
  item: { id: string; organizationId: string; quantity: number },
  delta: number,
  reason: string,
  ref: StockRef,
  batchId?: string,
) {
  const balanceAfter = item.quantity + delta;
  await tx.inventoryItem.update({ where: { id: item.id }, data: { quantity: balanceAfter } });
  await tx.stockMovement.create({
    data: { organizationId: item.organizationId, itemId: item.id, batchId, delta, balanceAfter, reason, ...ref },
  });
  item.quantity = balanceAfter;
  return balanceAfter;
}

const isExpired = (b: { expiresAt: Date | null }, now: Date) => b.expiresAt !== null && b.expiresAt <= now;

/** The ledger's first row for an item created with stock already on hand. */
export async function openStock(tx: Tx, item: { id: string; organizationId: string; quantity: number }, ref: StockRef) {
  await tx.stockMovement.create({
    data: { organizationId: item.organizationId, itemId: item.id, delta: item.quantity, balanceAfter: item.quantity, reason: 'opening', ...ref },
  });
}

export type Delivery = { batchNo: string; expiresAt?: Date | null; quantity: number; supplier?: string | null; unitCostBdt?: number | null };

/** A delivery: a new batch, or more of one already received with the same expiry. */
export async function receiveStock(orgId: string, itemId: string, delivery: Delivery, ref: StockRef) {
  return prisma.$transaction((tx) => receiveStockIn(tx, orgId, itemId, delivery, ref));
}

/**
 * The same, inside a caller's transaction: a goods receipt moves stock, the
 * purchase order and the ledger together or not at all.
 */
export async function receiveStockIn(tx: Tx, orgId: string, itemId: string, delivery: Delivery, ref: StockRef) {
  const item = await lockItem(tx, orgId, itemId);
  const existing = await tx.stockBatch.findUnique({ where: { itemId_batchNo: { itemId, batchNo: delivery.batchNo } } });
  const expiry = delivery.expiresAt ?? null;
  if (existing && (existing.expiresAt?.getTime() ?? null) !== (expiry?.getTime() ?? null)) {
    // One batch number with two expiry dates is a typing mistake, and
    // accepting it would put stock under the wrong date.
    throw Object.assign(new Error(`Batch ${delivery.batchNo} is already recorded with a different expiry`), { statusCode: 409 });
  }
  const batch = existing
    ? await tx.stockBatch.update({
        where: { id: existing.id },
        data: { quantity: { increment: delivery.quantity }, receivedQty: { increment: delivery.quantity } },
      })
    : await tx.stockBatch.create({
        data: {
          organizationId: orgId,
          itemId,
          batchNo: delivery.batchNo,
          expiresAt: expiry,
          quantity: delivery.quantity,
          receivedQty: delivery.quantity,
          supplier: delivery.supplier ?? null,
          unitCostBdt: delivery.unitCostBdt ?? null,
        },
      });
  const balance = await record(tx, item, delivery.quantity, 'receive', ref, batch.id);
  return { batch, quantity: balance };
}

/**
 * Takes up to `quantity` units off the shelf and says how many it could take.
 *
 * Dispensing draws batches first-expiry-first-out, skipping expired ones, then
 * unbatched stock. An adjustment -- breakage, a count that came up short --
 * cannot say which batch it hit, so it draws unbatched stock first and then
 * batches by expiry, expired ones included.
 */
/** What a take drew from: a batch, or stock with none. */
export type TakenPart = { batchId: string | null; batchNo: string | null; expiresAt: Date | null; unitCostBdt: number | null; quantity: number };

async function take(tx: Tx, item: { id: string; organizationId: string; quantity: number }, quantity: number, reason: 'dispense' | 'adjust' | 'transfer_out', ref: StockRef) {
  const parts: TakenPart[] = [];
  const now = new Date();
  const batches = await tx.stockBatch.findMany({
    where: { itemId: item.id, quantity: { gt: 0 } },
    orderBy: [{ expiresAt: { sort: 'asc', nulls: 'last' } }, { receivedAt: 'asc' }],
  });
  const batched = batches.reduce((s, b) => s + b.quantity, 0);
  let unbatched = Math.max(0, item.quantity - batched);
  let left = quantity;

  const fromUnbatched = async () => {
    const n = Math.min(left, unbatched);
    if (n > 0) {
      await record(tx, item, -n, reason, ref);
      parts.push({ batchId: null, batchNo: null, expiresAt: null, unitCostBdt: null, quantity: n });
      unbatched -= n;
      left -= n;
    }
  };
  const fromBatches = async (usable: typeof batches) => {
    for (const b of usable) {
      // Bounded by the item's own count too, so batches that somehow add up to
      // more than the shelf cannot take it below zero.
      const n = Math.min(left, b.quantity, item.quantity);
      if (n <= 0) break;
      await tx.stockBatch.update({ where: { id: b.id }, data: { quantity: { decrement: n } } });
      await record(tx, item, -n, reason, ref, b.id);
      parts.push({ batchId: b.id, batchNo: b.batchNo, expiresAt: b.expiresAt, unitCostBdt: b.unitCostBdt, quantity: n });
      left -= n;
    }
  };

  // What is handed to a patient or sent to another shelf must be usable:
  // soonest expiry first, never an expired batch.
  if (reason !== 'adjust') {
    await fromBatches(batches.filter((b) => !isExpired(b, now)));
    await fromUnbatched();
  } else {
    await fromUnbatched();
    await fromBatches(batches);
  }
  return { taken: quantity - left, shortfall: left, quantity: item.quantity, parts };
}

export async function takeStock(orgId: string, itemId: string, quantity: number, reason: 'dispense' | 'adjust', ref: StockRef) {
  return prisma.$transaction(async (tx) => take(tx, await lockItem(tx, orgId, itemId), quantity, reason, ref));
}

/** The same, inside a caller's transaction, so a shortfall can undo whatever else it was part of. */
export async function takeStockIn(tx: Tx, orgId: string, itemId: string, quantity: number, reason: 'dispense' | 'adjust', ref: StockRef) {
  return take(tx, await lockItem(tx, orgId, itemId), quantity, reason, ref);
}

/**
 * Goods going back to the supplier come off the shelf from the batch named,
 * never whichever expires first: what is returned is that damaged, recalled
 * or short-dated batch. Refuses more than the batch still holds.
 */
export async function returnStockIn(tx: Tx, orgId: string, itemId: string, batchNo: string, quantity: number, ref: StockRef) {
  const item = await lockItem(tx, orgId, itemId);
  const batch = await tx.stockBatch.findUnique({ where: { itemId_batchNo: { itemId, batchNo } } });
  if (!batch) throw Object.assign(new Error(`Batch ${batchNo} is not on the shelf`), { statusCode: 409 });
  const n = Math.min(batch.quantity, item.quantity);
  if (quantity > n) throw Object.assign(new Error(`Only ${n} of batch ${batchNo} are on the shelf`), { statusCode: 409 });
  await tx.stockBatch.update({ where: { id: batch.id }, data: { quantity: { decrement: quantity } } });
  return record(tx, item, -quantity, 'return', ref, batch.id);
}

/**
 * Medicine a patient brings back goes into the batch it left from, so its
 * expiry stays with it; units that had no batch go back with none. A batch
 * that has since expired takes nothing back: that is waste, to be written off,
 * not stock to hand to the next patient.
 */
export async function returnFromPatientIn(tx: Tx, orgId: string, itemId: string, batchId: string | null, quantity: number, ref: StockRef) {
  const item = await lockItem(tx, orgId, itemId);
  if (batchId) {
    const batch = await tx.stockBatch.findFirst({ where: { id: batchId, itemId } });
    if (!batch) throw Object.assign(new Error('The batch this was dispensed from is no longer on record'), { statusCode: 409 });
    if (isExpired(batch, new Date())) throw Object.assign(new Error(`Batch ${batch.batchNo} has expired; returned units of it are written off, not put back`), { statusCode: 409 });
    await tx.stockBatch.update({ where: { id: batch.id }, data: { quantity: { increment: quantity } } });
  }
  return record(tx, item, quantity, 'patient_return', ref, batchId ?? undefined);
}

/**
 * Moves stock from one item of a clinic to another -- the store to a chamber's
 * cupboard -- in the caller's transaction. Batches keep their number, expiry
 * and cost on the other side. Refuses whole when the source cannot give the
 * quantity in usable stock. The two items are locked in id order, so two
 * transfers crossing between the same pair queue rather than deadlock.
 */
export async function transferStockIn(tx: Tx, orgId: string, fromItemId: string, toItemId: string, quantity: number, ref: StockRef) {
  const [first, second] = [fromItemId, toItemId].sort();
  await lockItem(tx, orgId, first!);
  await lockItem(tx, orgId, second!);
  const from = await lockItem(tx, orgId, fromItemId);
  const taken = await take(tx, from, quantity, 'transfer_out', ref);
  if (taken.shortfall > 0) {
    throw Object.assign(new Error(`${from.name} has only ${taken.taken} usable to transfer, not ${quantity}`), { statusCode: 409 });
  }
  const to = await lockItem(tx, orgId, toItemId);
  for (const part of taken.parts) {
    if (part.batchNo === null) {
      await record(tx, to, part.quantity, 'transfer_in', ref);
      continue;
    }
    const existing = await tx.stockBatch.findUnique({ where: { itemId_batchNo: { itemId: toItemId, batchNo: part.batchNo } } });
    if (existing && (existing.expiresAt?.getTime() ?? null) !== (part.expiresAt?.getTime() ?? null)) {
      throw Object.assign(new Error(`Batch ${part.batchNo} is already at the destination with a different expiry`), { statusCode: 409 });
    }
    const batch = existing
      ? await tx.stockBatch.update({ where: { id: existing.id }, data: { quantity: { increment: part.quantity }, receivedQty: { increment: part.quantity } } })
      : await tx.stockBatch.create({
          data: { organizationId: orgId, itemId: toItemId, batchNo: part.batchNo, expiresAt: part.expiresAt, quantity: part.quantity, receivedQty: part.quantity, unitCostBdt: part.unitCostBdt, supplier: `Transfer from ${from.name}`.slice(0, 120) },
        });
    await record(tx, to, part.quantity, 'transfer_in', ref, batch.id);
  }
  return { from: from.quantity, to: to.quantity, parts: taken.parts };
}

/**
 * A signed correction inside a caller's transaction: an approved stock count
 * moves the count, its lines and the ledger together. Refuses to take more
 * than the shelf holds rather than flooring at zero and losing the difference.
 */
export async function adjustStockIn(tx: Tx, orgId: string, itemId: string, delta: number, ref: StockRef) {
  const item = await lockItem(tx, orgId, itemId);
  if (delta === 0) return item.quantity;
  if (delta > 0) return record(tx, item, delta, 'adjust', ref);
  const taken = await take(tx, item, -delta, 'adjust', ref);
  if (taken.shortfall > 0) throw Object.assign(new Error(`${item.name} has only ${item.quantity + taken.taken} on the system; the count would take ${-delta}`), { statusCode: 409 });
  return taken.quantity;
}

/** A signed correction: more goes in unbatched, less comes out as an adjustment. */
export async function changeStock(orgId: string, itemId: string, delta: number, ref: StockRef) {
  return prisma.$transaction(async (tx) => {
    const item = await lockItem(tx, orgId, itemId);
    if (delta < 0) return (await take(tx, item, -delta, 'adjust', ref)).quantity;
    return delta === 0 ? item.quantity : record(tx, item, delta, 'adjust', ref);
  });
}

/** Sets the count to what a physical count found. The difference is taken under the lock. */
export async function countStock(orgId: string, itemId: string, quantity: number, ref: StockRef) {
  return prisma.$transaction(async (tx) => {
    const item = await lockItem(tx, orgId, itemId);
    const delta = quantity - item.quantity;
    if (delta < 0) return (await take(tx, item, -delta, 'adjust', ref)).quantity;
    return delta === 0 ? item.quantity : record(tx, item, delta, 'adjust', ref);
  });
}

/** Writes off what is left of every expired batch in the organisation. */
/** `itemScope` narrows the sweep to some items -- a branch's, for a branch-restricted caller. */
export async function writeOffExpired(orgId: string, ref: StockRef, itemScope: Prisma.InventoryItemWhereInput = {}) {
  const now = new Date();
  const expired = await prisma.stockBatch.findMany({
    // A controlled drug's expired stock leaves through a counted, approved
    // stock count, never this one-person sweep.
    where: { organizationId: orgId, quantity: { gt: 0 }, expiresAt: { lte: now }, item: { ...itemScope, controlled: false } },
    select: { id: true, itemId: true },
  });
  let units = 0;
  for (const { id, itemId } of expired) {
    units += await prisma.$transaction(async (tx) => {
      const item = await lockItem(tx, orgId, itemId);
      // Re-read under the lock: a dispense may have run since the list above.
      const batch = await tx.stockBatch.findUniqueOrThrow({ where: { id } });
      if (batch.quantity === 0) return 0;
      await tx.stockBatch.update({ where: { id }, data: { quantity: 0 } });
      await record(tx, item, -batch.quantity, 'expire', ref, id);
      return batch.quantity;
    });
  }
  return { batches: expired.length, units };
}
