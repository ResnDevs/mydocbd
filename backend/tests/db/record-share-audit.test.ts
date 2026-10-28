import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import {
  createPatientRecordShare,
  importSharedRecord,
  lookupRecordShareByCode,
  revokePatientRecordShare,
} from '../../apps/api/src/services/record-share.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * Covers what the authorization suites cannot see: what the handler records
 * after the guard has said yes. createPatientRecordShare wrote
 * `actorRole: 'doctor'` as a literal, so a share issued by an administrator was
 * attributed to a doctor who had not issued it, and revoking a share wrote no
 * audit row at all -- leaving the trail showing codes that look live after they
 * were withdrawn.
 */
const prisma = new PrismaClient();

let orgId: string;
let patientId: string;
let adminId: string;

beforeAll(async () => {
  const stamp = Date.now();
  const org = await prisma.organization.create({
    data: { slug: `rs-audit-${stamp}`, name: 'Record Share Audit', timezone: 'Asia/Dhaka' },
  });
  orgId = org.id;

  const admin = await prisma.user.create({
    data: {
      organizationId: orgId,
      phone: `019${stamp % 100000}7`,
      role: 'admin' as never,
      name: 'Rokeya Admin',
    },
  });
  adminId = admin.id;

  const patient = await prisma.patient.create({
    data: {
      // Patient.id has no database default: it is the human-readable
      // "P-XXXXXXXX" the registry hands out, generated in application code.
      id: `P-RS-${stamp}`,
      organizationId: orgId,
      name: 'Shared Patient',
      init: 'SP',
      age: 41,
      sex: 'F',
      blood: 'B+',
      phone: `018${stamp % 100000}7`,
    },
  });
  patientId = patient.id;
});

afterAll(async () => {
  if (orgId) await prisma.organization.delete({ where: { id: orgId } }).catch(() => undefined);
  await prisma.$disconnect();
});

const auditRows = (action: string) =>
  prisma.auditLog.findMany({ where: { organizationId: orgId, action }, orderBy: { createdAt: 'desc' } });

describe('record share audit trail', () => {
  it('records the role that actually issued the share', async () => {
    const share = await createPatientRecordShare({
      patientId,
      orgId,
      userId: adminId,
      userName: 'Rokeya Admin',
      userRole: 'admin',
      daysValid: 3,
    });
    expect(share.shareCode).toBeTruthy();

    const rows = await auditRows('record_share.created');
    expect(rows).toHaveLength(1);
    expect(rows[0].actorRole).toBe('admin');
    expect(rows[0].actorId).toBe(adminId);
    expect(rows[0].target).toBe(patientId);
    expect(rows[0].detail).toBe(share.shareCode);
  });

  it('records the revocation as well as the issue', async () => {
    const share = await createPatientRecordShare({
      patientId,
      orgId,
      userId: adminId,
      userName: 'Rokeya Admin',
      userRole: 'admin',
      daysValid: 3,
    });

    await revokePatientRecordShare(patientId, orgId, share.id, {
      userId: adminId,
      userName: 'Rokeya Admin',
      userRole: 'admin',
    });

    const revoked = await auditRows('record_share.revoked');
    expect(revoked).toHaveLength(1);
    expect(revoked[0].actorRole).toBe('admin');
    expect(revoked[0].detail).toBe(share.shareCode);

    const row = await prisma.patientRecordShare.findUniqueOrThrow({ where: { id: share.id } });
    expect(row.revokedAt).not.toBeNull();
  });

  it('refuses to issue a share for a patient in another organisation', async () => {
    const other = await prisma.organization.create({
      data: { slug: `rs-other-${Date.now()}`, name: 'Other Clinic', timezone: 'Asia/Dhaka' },
    });
    const outsider = await prisma.patient.create({
      data: {
        id: `P-OT-${Date.now()}`,
        organizationId: other.id,
        name: 'Outside Patient',
        init: 'OP',
        age: 30,
        sex: 'M',
        blood: 'O+',
        phone: `017${Date.now() % 100000}7`,
      },
    });

    await expect(
      createPatientRecordShare({
        patientId: outsider.id,
        orgId,
        userId: adminId,
        userName: 'Rokeya Admin',
        userRole: 'admin',
      }),
    ).rejects.toMatchObject({ statusCode: 404 });

    await prisma.organization.delete({ where: { id: other.id } });
  });

  it('refuses to revoke a share belonging to another organisation', async () => {
    await expect(
      revokePatientRecordShare(patientId, 'some-other-org-id', 'no-such-share', {
        userId: adminId,
        userName: 'Rokeya Admin',
        userRole: 'admin',
      }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('reading a share from another clinic', () => {
  let viewerOrgId: string;
  let viewerId: string;

  beforeAll(async () => {
    const stamp = Date.now();
    viewerOrgId = (
      await prisma.organization.create({ data: { slug: `rs-viewer-${stamp}`, name: 'Viewing Clinic', timezone: 'Asia/Dhaka' } })
    ).id;
    viewerId = (
      await prisma.user.create({
        data: { organizationId: viewerOrgId, phone: `016${stamp % 100000}9`, role: 'doctor' as never, name: 'Dr Outside' },
      })
    ).id;
  });

  afterAll(async () => {
    if (viewerOrgId) await prisma.organization.delete({ where: { id: viewerOrgId } }).catch(() => undefined);
  });

  it('issues codes long enough that enumerating them is not practical', async () => {
    // Six characters was ~1e9 codes; ten is ~1e15.
    const share = await createPatientRecordShare({
      patientId, orgId, userId: adminId, userName: 'Rokeya Admin', userRole: 'admin',
    });
    expect(share.shareCode).toMatch(/^CC-[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$/);
  });

  it('still resolves a code issued in the old six-character format', async () => {
    const legacy = await prisma.patientRecordShare.create({
      data: {
        sourceOrgId: orgId, sourcePatientId: patientId, shareCode: `CC-L${Date.now() % 100000}`.slice(0, 9),
        expiresAt: new Date(Date.now() + 86_400_000), createdById: adminId, createdByName: 'Rokeya Admin',
      },
    });
    const { share } = await lookupRecordShareByCode(legacy.shareCode);
    expect(share.id).toBe(legacy.id);
  });

  it("records an outside lookup in the source clinic's trail", async () => {
    const issued = await createPatientRecordShare({
      patientId, orgId, userId: adminId, userName: 'Rokeya Admin', userRole: 'admin',
    });
    await lookupRecordShareByCode(issued.shareCode, {
      userId: viewerId, userName: 'Dr Outside', userRole: 'doctor', orgId: viewerOrgId, action: 'looked_up',
    });
    const rows = await prisma.auditLog.findMany({
      where: { organizationId: orgId, action: 'record_share.looked_up_externally', detail: { contains: issued.shareCode } },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.actorId).toBe(viewerId);
    expect(rows[0]!.detail).toContain('Viewing Clinic');
    // And nothing is written to the viewer's own trail by the lookup.
    expect(await prisma.auditLog.count({ where: { organizationId: viewerOrgId, detail: { contains: issued.shareCode } } })).toBe(0);
  });

  it("records an outside import in the source clinic's trail too", async () => {
    const issued = await createPatientRecordShare({
      patientId, orgId, userId: adminId, userName: 'Rokeya Admin', userRole: 'admin',
    });
    await importSharedRecord({ code: issued.shareCode, targetOrgId: viewerOrgId, userId: viewerId, userName: 'Dr Outside', userRole: 'doctor' });
    expect(
      await prisma.auditLog.count({
        where: { organizationId: orgId, action: 'record_share.imported_externally', detail: { contains: issued.shareCode } },
      }),
    ).toBe(1);
  });
});
