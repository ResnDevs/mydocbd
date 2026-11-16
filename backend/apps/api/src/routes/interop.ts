import { createHash, randomBytes } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { prisma } from '@connected-care/db';
import { z } from 'zod';
import { requireActiveSubscription } from '../plugins/auth-guard.js';
import { requirePermission } from '../plugins/permissions.js';
import { hl7Ack, Hl7Error, parseHl7 } from '../lib/hl7.js';
import { AstmError, parseAstm } from '../lib/astm.js';
import { lockOrder, rowsFor, type ResultInput } from '../lib/lab-results.js';
import { assertSafePacsUrl } from '../services/dicomweb.js';

/**
 * A clinic's own integrations: the analysers that post results, and its PACS.
 * (routes/integrations.ts is the platform's.)
 *
 * An analyser cannot hold a user session, so it authenticates with a device key:
 * 32 random bytes, shown once when the device is added, kept only as its
 * SHA-256. The key carries the clinic. Nothing in a message chooses the clinic:
 * an accession that is not this clinic's is refused like an unknown one.
 *
 * Results arrive unverified. A person still verifies the report.
 */

const ADMIN = [requirePermission('integration:administer'), requireActiveSubscription];
const hash = (key: string) => createHash('sha256').update(key).digest('hex');
const err = (statusCode: number, message: string) => Object.assign(new Error(message), { statusCode });

/** The device a request's `Authorization: Device <key>` names, or 401. */
async function deviceOf(request: FastifyRequest) {
  const header = request.headers.authorization ?? '';
  const key = /^Device\s+(\S+)$/i.exec(header)?.[1];
  if (!key) throw err(401, 'A device key is required: Authorization: Device <key>');
  const device = await prisma.analyserDevice.findUnique({ where: { keyHash: hash(key) } });
  if (!device || !device.active) throw err(401, 'Unknown or revoked device key');
  return device;
}

interface Incoming {
  accession: string;
  code: string;
  name: string | null;
  value: string;
  unit: string | null;
  status: string;
}

export async function interopRoutes(app: FastifyInstance) {
  /* ── Devices ───────────────────────────────────────────────────────────── */

  app.get('/interop/analysers', { preHandler: ADMIN }, async (request) => {
    const rows = await prisma.analyserDevice.findMany({ where: { organizationId: request.user.orgId }, orderBy: { createdAt: 'desc' } });
    return {
      devices: rows.map((d) => ({ id: d.id, name: d.name, keyPrefix: d.keyPrefix, active: d.active, lastSeenAt: d.lastSeenAt?.toISOString() ?? null, createdAt: d.createdAt.toISOString() })),
    };
  });

  /** Add a device. The key is in this response and nowhere else, ever. */
  app.post('/interop/analysers', { preHandler: ADMIN }, async (request, reply) => {
    const { name } = z.object({ name: z.string().trim().min(2).max(80) }).parse(request.body);
    const key = `mdbd_${randomBytes(32).toString('base64url')}`;
    const d = await prisma.analyserDevice.create({
      data: { organizationId: request.user.orgId, name, keyHash: hash(key), keyPrefix: key.slice(0, 12), createdById: request.user.sub },
    });
    await prisma.auditLog.create({
      data: { organizationId: request.user.orgId, actorId: request.user.sub, actorName: request.user.name ?? 'Staff', actorRole: request.user.role, action: 'interop.analyser_added', target: d.id, detail: name },
    });
    return reply.status(201).send({ id: d.id, name: d.name, keyPrefix: d.keyPrefix, key });
  });

  app.post('/interop/analysers/:id/revoke', { preHandler: ADMIN }, async (request) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const moved = await prisma.analyserDevice.updateMany({ where: { id, organizationId: request.user.orgId, active: true }, data: { active: false, revokedAt: new Date() } });
    if (moved.count !== 1) {
      const exists = await prisma.analyserDevice.count({ where: { id, organizationId: request.user.orgId } });
      throw err(exists ? 409 : 404, exists ? 'Already revoked' : 'Device not found');
    }
    await prisma.auditLog.create({
      data: { organizationId: request.user.orgId, actorId: request.user.sub, actorName: request.user.name ?? 'Staff', actorRole: request.user.role, action: 'interop.analyser_revoked', target: id },
    });
    return { id, active: false };
  });

  /* ── Results from an analyser ──────────────────────────────────────────── */

  /**
   * An HL7 v2 ORU^R01 or an ASTM LIS2-A2 message, as text. Each result is
   * stored against its order or refused with a reason; one bad result does not
   * lose the others. Within an order, a test the analyser reports replaces
   * that test's earlier unverified value and leaves the rest alone.
   */
  app.post('/integrations/analyser/results', { bodyLimit: 256 * 1024 }, async (request, reply) => {
    const device = await deviceOf(request);
    const raw = typeof request.body === 'string' ? request.body : '';
    if (!raw.trim()) throw err(400, 'Send the message as text/plain');

    let format: 'hl7' | 'astm';
    let controlId = '';
    let incoming: Incoming[];
    try {
      if (/^\x0b?MSH/.test(raw.trimStart())) {
        format = 'hl7';
        const m = parseHl7(raw);
        controlId = m.controlId;
        incoming = m.results;
      } else if (/^[\x05\x02]|^[0-7]?H\|/.test(raw.trimStart())) {
        format = 'astm';
        incoming = parseAstm(raw).results;
      } else {
        throw err(400, 'Neither HL7 v2 (MSH) nor ASTM (H record)');
      }
    } catch (e) {
      if (e instanceof Hl7Error || e instanceof AstmError) {
        return reply.status(400).send({ error: { code: 'UNREADABLE', message: e.message }, ...(controlId && { ack: hl7Ack(controlId, 'AR', e.message) }) });
      }
      throw e;
    }

    const orgId = device.organizationId;
    const stored: Array<{ accession: string; code: string; value: string }> = [];
    const refused: Array<{ accession: string; code: string; reason: string }> = [];
    const byAccession = new Map<string, Incoming[]>();
    for (const r of incoming) {
      // X: the analyser could not measure it; D: the sender deleted it. Neither is a value.
      if (r.status === 'X' || r.status === 'D') {
        refused.push({ accession: r.accession, code: r.code, reason: `not a result (status ${r.status})` });
        continue;
      }
      if (!r.value) {
        refused.push({ accession: r.accession, code: r.code, reason: 'no value' });
        continue;
      }
      byAccession.set(r.accession, [...(byAccession.get(r.accession) ?? []), r]);
    }

    for (const [accession, results] of byAccession) {
      const refuseAll = (reason: string) => results.forEach((r) => refused.push({ accession, code: r.code, reason }));
      // The clinic comes from the device, never from the message.
      const specimen = await prisma.specimen.findFirst({
        where: { accession, order: { organizationId: orgId } },
        select: { id: true, orderId: true, rejectedAt: true, order: { select: { items: { select: { id: true, testId: true } } } } },
      });
      if (!specimen) {
        refuseAll('unknown accession');
        continue;
      }
      if (specimen.rejectedAt) {
        refuseAll('specimen rejected');
        continue;
      }
      const tests = await prisma.labTest.findMany({
        where: { organizationId: orgId, code: { in: [...new Set(results.map((r) => r.code))] } },
        select: { id: true, code: true, name: true, parentId: true },
      });
      const byCode = new Map(tests.map((t) => [t.code, t]));
      const inputs: ResultInput[] = [];
      const kept: Incoming[] = [];
      for (const r of results) {
        const test = byCode.get(r.code);
        if (!test) {
          refused.push({ accession, code: r.code, reason: 'test code not in this clinic’s catalogue' });
          continue;
        }
        // The order line it answers: the test itself, or the panel it belongs to.
        const item = specimen.order.items.find((i) => i.testId === test.id) ?? specimen.order.items.find((i) => test.parentId && i.testId === test.parentId);
        inputs.push({ analyte: test.name, value: r.value.slice(0, 60), unit: r.unit?.slice(0, 24) ?? undefined, testId: test.id, orderItemId: item?.id, note: r.status === 'P' ? 'Preliminary (analyser)' : undefined });
        kept.push(r);
      }
      if (inputs.length === 0) continue;

      const built = await rowsFor(orgId, specimen.orderId, inputs, `device:${device.id}`);
      if ('refused' in built) {
        kept.forEach((r) => refused.push({ accession, code: r.code, reason: built.refused.message }));
        continue;
      }
      const testIds = inputs.map((i) => i.testId!);
      const done = await prisma.$transaction(async (tx) => {
        const locked = await lockOrder(tx, orgId, specimen.orderId);
        if (!locked || locked.verifiedAt) return false;
        await tx.labResult.deleteMany({ where: { orderId: specimen.orderId, testId: { in: testIds }, verifiedAt: null, supersededAt: null } });
        const last = await tx.labResult.aggregate({ where: { orderId: specimen.orderId }, _max: { sortOrder: true } });
        const base = (last._max.sortOrder ?? -1) + 1;
        await tx.labResult.createMany({ data: built.rows.map((row, i) => ({ ...row, specimenId: specimen.id, sortOrder: base + i })) });
        await tx.labOrder.update({ where: { id: specimen.orderId }, data: { status: 'resulted' } });
        await tx.auditLog.create({
          data: { organizationId: orgId, actorId: `device:${device.id}`, actorName: device.name, actorRole: 'device', action: 'lab.results_received', target: specimen.orderId, detail: `${accession}: ${kept.map((r) => r.code).join(', ')}` },
        });
        return true;
      });
      if (!done) {
        kept.forEach((r) => refused.push({ accession, code: r.code, reason: 'report already verified; correct it by amendment' }));
        continue;
      }
      kept.forEach((r) => stored.push({ accession, code: r.code, value: r.value }));
    }

    await prisma.analyserDevice.update({ where: { id: device.id }, data: { lastSeenAt: new Date() } });
    return {
      format,
      stored,
      refused,
      ...(format === 'hl7' && { ack: hl7Ack(controlId, refused.length ? 'AE' : 'AA', refused.length ? `${refused.length} result(s) refused` : '') }),
    };
  });

  /* ── PACS ──────────────────────────────────────────────────────────────── */

  app.get('/interop/pacs', { preHandler: ADMIN }, async (request) => {
    const c = await prisma.pacsConnection.findUnique({ where: { organizationId: request.user.orgId } });
    return c
      ? { configured: true, baseUrl: c.baseUrl, username: c.username, passwordSet: Boolean(c.password), updatedAt: c.updatedAt.toISOString() }
      : { configured: false };
  });

  /** Set the PACS. A password left out keeps the one stored; an empty one clears it. */
  app.put('/interop/pacs', { preHandler: ADMIN }, async (request) => {
    const body = z
      .object({ baseUrl: z.string().trim().url().max(300), username: z.string().trim().max(120).nullish(), password: z.string().max(200).nullish() })
      .parse(request.body);
    const baseUrl = body.baseUrl.replace(/\/+$/, '');
    await assertSafePacsUrl(baseUrl);
    const orgId = request.user.orgId;
    await prisma.pacsConnection.upsert({
      where: { organizationId: orgId },
      create: { organizationId: orgId, baseUrl, username: body.username || null, password: body.password || null, updatedById: request.user.sub },
      update: { baseUrl, username: body.username || null, ...(body.password !== undefined && { password: body.password || null }), updatedById: request.user.sub },
    });
    await prisma.auditLog.create({
      data: { organizationId: orgId, actorId: request.user.sub, actorName: request.user.name ?? 'Staff', actorRole: request.user.role, action: 'interop.pacs_saved', target: orgId, detail: baseUrl },
    });
    return { configured: true, baseUrl };
  });
}
