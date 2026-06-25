import type { FastifyInstance } from 'fastify';
import { deskInvoiceSchema } from '@connected-care/backend-shared';
import { prisma } from '@connected-care/db';
import { requireRole } from '../plugins/auth-guard.js';
import { deskInvoiceReceiptHtml } from '../lib/receipt-html.js';

type InvoiceMeta = {
  invoiceId: string;
  amountBdt: number;
  paid: boolean;
  createdAt: string;
};

function parseInvoiceMeta(meta: string | null): InvoiceMeta | null {
  if (!meta) return null;
  try {
    const parsed = JSON.parse(meta) as InvoiceMeta;
    if (parsed.invoiceId && typeof parsed.amountBdt === 'number') return parsed;
  } catch {
    /* ignore */
  }
  return null;
}

function formatInvoiceId(seq: number) {
  return `INV-${String(seq).padStart(4, '0')}`;
}

export async function deskRoutes(app: FastifyInstance) {
  app.get('/desk/billing', { preHandler: requireRole('assistant', 'admin') }, async (request) => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);

    const appts = await prisma.appointment.findMany({
      where: {
        patient: { organizationId: request.user.orgId },
        slotAt: { gte: start, lt: end },
        meta: { not: null },
      },
      include: { patient: true },
      orderBy: { slotAt: 'desc' },
    });

    const invoices = appts
      .map((a) => {
        const inv = parseInvoiceMeta(a.meta);
        if (!inv) return null;
        return {
          id: inv.invoiceId,
          appointmentId: a.id,
          patient: a.patient.name,
          patientId: a.patientId,
          amountBdt: inv.amountBdt,
          amount: `৳ ${inv.amountBdt.toLocaleString('en-BD')}`,
          status: inv.paid ? 'Paid' : 'Pending',
          date: a.slotAt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
        };
      })
      .filter(Boolean) as Array<{
      id: string;
      appointmentId: string;
      patient: string;
      patientId: string;
      amountBdt: number;
      amount: string;
      status: string;
      date: string;
    }>;

    const collected = invoices.filter((i) => i.status === 'Paid').reduce((s, i) => s + i.amountBdt, 0);
    const pending = invoices.filter((i) => i.status === 'Pending').length;

    return {
      collectedToday: collected,
      collectedDisplay: `৳ ${collected.toLocaleString('en-BD')}`,
      invoiceCount: invoices.length,
      pendingCount: pending,
      invoices,
    };
  });

  app.post('/desk/billing', { preHandler: requireRole('assistant', 'admin') }, async (request, reply) => {
    const body = deskInvoiceSchema.parse(request.body);
    const patient = await prisma.patient.findFirst({
      where: { id: body.patientId, organizationId: request.user.orgId },
    });
    if (!patient) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient not found' } });

    const profile = await prisma.assistantProfile.findUnique({
      where: { userId: request.user.sub },
      include: { context: true },
    });
    const doctorId = profile?.context?.doctorId;
    const chamberId = profile?.context?.chamberId;
    if (!doctorId || !chamberId) {
      return reply.status(400).send({ error: { code: 'NO_CONTEXT', message: 'Set assistant doctor and chamber in Settings first' } });
    }

    const todayCount = await prisma.appointment.count({
      where: {
        patient: { organizationId: request.user.orgId },
        meta: { contains: 'invoiceId' },
        slotAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) },
      },
    });
    const invoiceId = formatInvoiceId(todayCount + 2400);
    const meta: InvoiceMeta = {
      invoiceId,
      amountBdt: body.amountBdt,
      paid: body.paid,
      createdAt: new Date().toISOString(),
    };

    const appt = await prisma.appointment.create({
      data: {
        patientId: body.patientId,
        doctorId,
        chamberId,
        slotAt: new Date(),
        status: 'completed',
        meta: JSON.stringify(meta),
      },
      include: { patient: true },
    });

    await prisma.auditLog.create({
      data: {
        organizationId: request.user.orgId,
        actorId: request.user.sub,
        actorName: request.user.name,
        actorRole: request.user.role,
        action: 'desk.invoice',
        target: appt.id,
        detail: `${invoiceId} · ${patient.name} · ৳${body.amountBdt}`,
      },
    });

    return {
      id: invoiceId,
      appointmentId: appt.id,
      patient: patient.name,
      amountBdt: body.amountBdt,
      status: body.paid ? 'Paid' : 'Pending',
    };
  });

  app.patch('/desk/billing/:appointmentId', { preHandler: requireRole('assistant', 'admin') }, async (request, reply) => {
    const { appointmentId } = request.params as { appointmentId: string };
    const appt = await prisma.appointment.findFirst({
      where: { id: appointmentId, patient: { organizationId: request.user.orgId } },
    });
    if (!appt) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Invoice not found' } });

    const inv = parseInvoiceMeta(appt.meta);
    if (!inv) return reply.status(400).send({ error: { code: 'BAD_REQUEST', message: 'Not an invoice record' } });

    inv.paid = true;
    await prisma.appointment.update({
      where: { id: appointmentId },
      data: { meta: JSON.stringify(inv), status: 'completed' },
    });
    return { ok: true, status: 'Paid' };
  });

  app.get('/desk/billing/:appointmentId/receipt', { preHandler: requireRole('assistant', 'admin', 'doctor') }, async (request, reply) => {
    const { appointmentId } = request.params as { appointmentId: string };
    const appt = await prisma.appointment.findFirst({
      where: { id: appointmentId, patient: { organizationId: request.user.orgId } },
      include: { patient: true, chamber: { include: { organization: true } } },
    });
    if (!appt) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Invoice not found' } });

    const inv = parseInvoiceMeta(appt.meta);
    if (!inv) return reply.status(400).send({ error: { code: 'BAD_REQUEST', message: 'Not an invoice record' } });

    const html = deskInvoiceReceiptHtml({
      invoiceId: inv.invoiceId,
      patientName: appt.patient.name,
      orgName: appt.chamber.organization.name,
      status: inv.paid ? 'Paid' : 'Pending',
      date: appt.slotAt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
      amountBdt: inv.amountBdt,
    });

    return reply.header('Content-Type', 'text/html; charset=utf-8').send(html);
  });
}
