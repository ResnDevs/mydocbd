import { randomBytes } from 'node:crypto';
import { prisma } from '@connected-care/db';

export async function generatePatientId(): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const id = `P-${randomBytes(4).toString('hex').toUpperCase()}`;
    const exists = await prisma.patient.findUnique({ where: { id }, select: { id: true } });
    if (!exists) return id;
  }
  return `P-${randomBytes(6).toString('hex').toUpperCase()}`;
}
