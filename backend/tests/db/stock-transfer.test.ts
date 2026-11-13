import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { inventoryRoutes } from '../../apps/api/src/routes/inventory.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * Stock moving between a clinic's own locations, and the line between saying
 * how many of an item there are and saying what the item is.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId: string;
const tokens = {} as Record<'storekeeper' | 'admin' | 'counter' | 'cataloguer', string>;
const stamp = `${Date.now()}`;
let seq = 0;
const DAY = 86_400_000;

beforeAll(async () => {
  await seedRbac(prisma);
  app = Fastify({ logger: false });
  await app.register(jwt, { secret: process.env.JWT_SECRET ?? 'check-secret', sign: { expiresIn: '7d' } });
  app.setErrorHandler((err, _req, reply) => {
    const issues = (err as { issues?: unknown[] }).issues;
    if (issues) return reply.status(400).send({ error: 'Invalid input' });
    if (typeof err.statusCode === 'number') return reply.status(err.statusCode).send({ error: err.message });
    return reply.status(500).send({ error: 'Internal Server Error', message: err.message });
  });
  await app.register(async (api) => inventoryRoutes(api), { prefix: '/api/v1' });
  await app.ready();

  orgId = (await prisma.organization.create({ data: { slug: `transfer-${stamp}`, name: 'Transfer Clinic', timezone: 'Asia/Dhaka' } })).id;
  let n = 0;
  const user = async (key: keyof typeof tokens, role: string, grant: { preset: string } | { permissions: string[] } | null) => {
    const u = await prisma.user.create({ data: { organizationId: orgId, phone: `012${n++}${stamp.slice(-7)}`, role: role as never, name: `Stock ${key}` } });
    if (grant) {
      const roleId =
        'preset' in grant
          ? (await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug: grant.preset } })).id
          : (await prisma.accessRole.create({ data: { organizationId: orgId, name: `Only ${key}`, permissions: { create: (await prisma.permission.findMany({ where: { key: { in: grant.permissions } } })).map((p) => ({ permissionId: p.id })) } } })).id;
      await prisma.userAccessRole.create({ data: { userId: u.id, roleId } });
    }
    tokens[key] = app.jwt.sign({ sub: u.id, orgId, role: role as never, name: u.name });
  };
  // The administrator and the storekeeper transfer. The last two hold one
  // half each of what the item route used to give together -- no preset
  // does, so each is a role of one -- and neither may transfer.
  await user('admin', 'admin', null);
  await user('storekeeper', 'admin', { preset: 'storekeeper' });
  await user('counter', 'lab_tech', { permissions: ['inventory:read', 'inventory:adjust'] });
  await user('cataloguer', 'lab_tech', { permissions: ['inventory:read', 'inventory:administer'] });
});

afterAll(async () => {
  await app?.close();
  if (orgId) await deleteOrganization(orgId);
  await prisma.$disconnect();
});

const call = (method: string, url: string, payload?: unknown, who: keyof typeof tokens = 'storekeeper') => {
  const opts: InjectOptions = { method: method as InjectOptions['method'], url: `/api/v1${url}`, headers: { authorization: `Bearer ${tokens[who]}` } };
  if (payload !== undefined) opts.payload = payload as InjectOptions['payload'];
  return app.inject(opts);
};
const item = async (quantity = 0, extra: Record<string, unknown> = {}) => {
  const created = await prisma.inventoryItem.create({ data: { organizationId: orgId, name: `Item ${stamp}-${++seq}`, quantity, ...extra } });
  if (quantity > 0) await prisma.stockMovement.create({ data: { organizationId: orgId, itemId: created.id, delta: quantity, balanceAfter: quantity, reason: 'opening' } });
  return created.id;
};
const batch = async (itemId: string, batchNo: string, quantity: number, days: number) => {
  const b = await prisma.stockBatch.create({ data: { organizationId: orgId, itemId, batchNo, quantity, receivedQty: quantity, expiresAt: new Date(Date.now() + days * DAY), unitCostBdt: 12 } });
  const updated = await prisma.inventoryItem.update({ where: { id: itemId }, data: { quantity: { increment: quantity } } });
  await prisma.stockMovement.create({ data: { organizationId: orgId, itemId, batchId: b.id, delta: quantity, balanceAfter: updated.quantity, reason: 'receive' } });
};
const onHand = async (id: string) => (await prisma.inventoryItem.findUniqueOrThrow({ where: { id } })).quantity;
const batches = async (itemId: string) => (await prisma.stockBatch.findMany({ where: { itemId }, orderBy: { batchNo: 'asc' } })).map((b) => [b.batchNo, b.quantity]);
const ledgerAgrees = async (itemId: string) => {
  const last = await prisma.stockMovement.findFirst({ where: { itemId }, orderBy: { seq: 'desc' } });
  expect(last?.balanceAfter, 'the ledger disagrees with the count').toBe(await onHand(itemId));
};
const transfer = (fromItemId: string, toItemId: string, quantity: number, who: keyof typeof tokens = 'storekeeper') => call('POST', '/inventory/transfers', { fromItemId, toItemId, quantity, note: 'Restock' }, who);

describe('a transfer between two of the clinic’s own items', () => {
  it('leaves one and arrives at the other, batches keeping their number and expiry, on both ledgers', async () => {
    const [store, cupboard] = [await item(), await item()];
    await batch(store, 'SOON', 6, 30);
    await batch(store, 'LATE', 20, 300);
    const res = await transfer(store, cupboard, 10);
    expect(res.statusCode, res.body).toBe(201);
    expect(res.json()).toMatchObject({ quantity: 10, from: { id: store }, to: { id: cupboard }, movedByName: 'Stock storekeeper' });

    expect(await onHand(store)).toBe(16);
    expect(await onHand(cupboard)).toBe(10);
    expect(await batches(store)).toEqual([['LATE', 16], ['SOON', 0]]);
    expect(await batches(cupboard)).toEqual([['LATE', 4], ['SOON', 6]]);
    const arrived = await prisma.stockBatch.findUniqueOrThrow({ where: { itemId_batchNo: { itemId: cupboard, batchNo: 'SOON' } } });
    const left = await prisma.stockBatch.findUniqueOrThrow({ where: { itemId_batchNo: { itemId: store, batchNo: 'SOON' } } });
    expect(arrived.expiresAt).toEqual(left.expiresAt);
    expect(arrived.unitCostBdt).toBe(12);
    await ledgerAgrees(store);
    await ledgerAgrees(cupboard);

    const id = res.json().id as string;
    const moves = await prisma.stockMovement.findMany({ where: { refType: 'stockTransfer', refId: id } });
    expect(moves.filter((m) => m.itemId === store).reduce((s, m) => s + m.delta, 0)).toBe(-10);
    expect(moves.filter((m) => m.itemId === cupboard).reduce((s, m) => s + m.delta, 0)).toBe(10);
    expect(new Set(moves.map((m) => m.reason))).toEqual(new Set(['transfer_out', 'transfer_in']));
    expect((await call('GET', '/inventory/transfers')).json().transfers[0]).toMatchObject({ id, quantity: 10 });
  });

  it('adds to a batch already at the destination, and carries stock that has no batch', async () => {
    const [store, cupboard] = [await item(5), await item()];
    await batch(store, 'B1', 4, 90);
    expect((await transfer(store, cupboard, 3)).statusCode).toBe(201);
    expect((await transfer(store, cupboard, 4)).statusCode).toBe(201);
    // Batches go first; the three left over had none.
    expect(await batches(cupboard)).toEqual([['B1', 4]]);
    expect(await onHand(cupboard)).toBe(7);
    expect(await onHand(store)).toBe(2);
    await ledgerAgrees(cupboard);
  });

  it('is refused whole when the source cannot give it in usable stock', async () => {
    const [store, cupboard] = [await item(), await item()];
    await batch(store, 'GOOD', 3, 60);
    await batch(store, 'DEAD', 10, -1);
    // Thirteen on the books, three usable: expired stock is not sent on.
    expect((await transfer(store, cupboard, 4)).statusCode).toBe(409);
    expect(await onHand(store)).toBe(13);
    expect(await onHand(cupboard)).toBe(0);
    expect(await prisma.stockTransfer.count({ where: { fromItemId: store } })).toBe(0);
    expect(await prisma.stockMovement.count({ where: { itemId: cupboard } })).toBe(0);
    expect((await transfer(store, cupboard, 3)).statusCode).toBe(201);
  });

  it('refuses the same batch number arriving under a different expiry', async () => {
    const [store, cupboard] = [await item(), await item()];
    await batch(store, 'CLASH', 5, 60);
    await batch(cupboard, 'CLASH', 5, 400);
    expect((await transfer(store, cupboard, 2)).statusCode).toBe(409);
    expect(await onHand(store)).toBe(5);
    expect(await onHand(cupboard)).toBe(5);
  });

  it('is between two different items of this clinic, by someone who may transfer', async () => {
    const [a, b] = [await item(5), await item()];
    expect((await transfer(a, a, 1)).statusCode).toBe(400);
    expect((await transfer(a, 'no-such-item', 1)).statusCode).toBe(404);
    const other = await prisma.organization.create({ data: { slug: `transfer-other-${stamp}`, name: 'Other', timezone: 'Asia/Dhaka' } });
    try {
      const theirs = await prisma.inventoryItem.create({ data: { organizationId: other.id, name: 'Theirs', quantity: 9 } });
      expect((await transfer(theirs.id, b, 1)).statusCode).toBe(404);
      expect((await transfer(a, theirs.id, 1)).statusCode).toBe(404);
      expect((await prisma.inventoryItem.findUniqueOrThrow({ where: { id: theirs.id } })).quantity).toBe(9);
    } finally {
      await deleteOrganization(other.id);
    }
    // Adjusting stock is not transferring it.
    expect((await transfer(a, b, 1, 'counter')).statusCode).toBe(403);
    expect(await onHand(a)).toBe(5);
  });

  it('moves a controlled drug only onto another controlled item', async () => {
    const since = { controlled: true, controlledSince: new Date(Date.now() - DAY) };
    const [controlled, plain, alsoControlled] = [await item(5, since), await item(5), await item(0, since)];
    expect((await transfer(controlled, plain, 1)).statusCode).toBe(409);
    expect((await transfer(plain, controlled, 1)).statusCode).toBe(409);
    expect((await transfer(controlled, alsoControlled, 2)).statusCode).toBe(201);
    expect(await onHand(controlled)).toBe(3);
    expect(await onHand(alsoControlled)).toBe(2);
    expect(await onHand(plain)).toBe(5);
  });

  it('two transfers crossing between the same pair both land, and neither deadlocks', async () => {
    const [a, b] = [await item(10), await item(10)];
    const results = await Promise.all([transfer(a, b, 3), transfer(b, a, 5), transfer(a, b, 1), transfer(b, a, 2)]);
    expect(results.map((r) => r.statusCode)).toEqual([201, 201, 201, 201]);
    expect(await onHand(a)).toBe(13);
    expect(await onHand(b)).toBe(7);
    await ledgerAgrees(a);
    await ledgerAgrees(b);
  });

  it('waits for a movement in progress on the source, then takes only what is left', async () => {
    const [a, b] = [await item(5), await item()];
    const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const other = prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "InventoryItem" WHERE "id" = ${a} FOR UPDATE`;
      await tx.inventoryItem.update({ where: { id: a }, data: { quantity: 1 } });
      await tx.stockMovement.create({ data: { organizationId: orgId, itemId: a, delta: -4, balanceAfter: 1, reason: 'adjust' } });
      await tx.$executeRaw`SELECT pg_sleep(0.6)`;
    }, { timeout: 10_000 });
    await pause(150);
    const res = await transfer(a, b, 5);
    await other;
    expect(res.statusCode).toBe(409);
    expect(await onHand(a)).toBe(1);
    expect(await onHand(b)).toBe(0);
  });
});

describe('how many there are, and what the item is', () => {
  it('a movement is a count or a change, with its reason, on the ledger', async () => {
    const id = await item(10);
    expect((await call('POST', `/inventory/${id}/movements`, { delta: -3, reason: 'Two broken, one spilt' }, 'counter')).json()).toEqual({ id, quantity: 7 });
    expect((await call('POST', `/inventory/${id}/movements`, { quantity: 9, reason: 'Shelf count' }, 'counter')).json()).toEqual({ id, quantity: 9 });
    const moves = await prisma.stockMovement.findMany({ where: { itemId: id, reason: 'adjust' }, orderBy: { seq: 'asc' } });
    expect(moves.map((m) => [m.delta, m.balanceAfter, m.note])).toEqual([[-3, 7, 'Two broken, one spilt'], [2, 9, 'Shelf count']]);
    await ledgerAgrees(id);
    for (const bad of [{ delta: 1 }, { reason: 'No number' }, { delta: 1, quantity: 5, reason: 'Both' }, { delta: 1, reason: ' ' }]) {
      expect((await call('POST', `/inventory/${id}/movements`, bad, 'counter')).statusCode, JSON.stringify(bad)).toBe(400);
    }
    expect(await onHand(id)).toBe(9);
  });

  it('a controlled drug takes no one-person movement', async () => {
    const id = await item(10, { controlled: true, controlledSince: new Date(Date.now() - DAY) });
    expect((await call('POST', `/inventory/${id}/movements`, { delta: -1, reason: 'Broken ampoule' }, 'counter')).statusCode).toBe(409);
    expect(await onHand(id)).toBe(10);
  });

  it('each half of the item route asks for its own permission', async () => {
    const id = await item(10);
    const name = async () => (await prisma.inventoryItem.findUniqueOrThrow({ where: { id } })).name;
    const before = await name();
    // Counting does not rename; naming does not count.
    expect((await call('PATCH', `/inventory/${id}`, { name: 'Renamed by a counter' }, 'counter')).statusCode).toBe(403);
    expect((await call('PATCH', `/inventory/${id}`, { delta: -1, name: 'Both at once' }, 'counter')).statusCode).toBe(403);
    expect((await call('PATCH', `/inventory/${id}`, { delta: -1 }, 'cataloguer')).statusCode).toBe(403);
    expect((await call('POST', `/inventory/${id}/movements`, { delta: -1, reason: 'Not theirs' }, 'cataloguer')).statusCode).toBe(403);
    expect(await name()).toBe(before);
    expect(await onHand(id)).toBe(10);

    expect((await call('PATCH', `/inventory/${id}`, { delta: -2 }, 'counter')).statusCode).toBe(200);
    expect((await call('PATCH', `/inventory/${id}`, { name: 'Renamed by its keeper', reorderAt: 4 }, 'cataloguer')).statusCode).toBe(200);
    expect(await prisma.inventoryItem.findUniqueOrThrow({ where: { id } })).toMatchObject({ name: 'Renamed by its keeper', reorderAt: 4, quantity: 8 });
    // The clinic's administrator holds both, and one request may still do both.
    expect((await call('PATCH', `/inventory/${id}`, { delta: 1, unit: 'box' }, 'admin')).statusCode).toBe(200);
    expect(await prisma.inventoryItem.findUniqueOrThrow({ where: { id } })).toMatchObject({ unit: 'box', quantity: 9 });
  });
});
