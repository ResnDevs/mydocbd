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

  app.get('/desk/billing/day-end', { preHandler: requireRole('assistant', 'admin', 'doctor') }, async (request, reply) => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);

    const org = await prisma.organization.findUnique({ where: { id: request.user.orgId }, select: { name: true } });
    const appts = await prisma.appointment.findMany({
      where: {
        patient: { organizationId: request.user.orgId },
        slotAt: { gte: start, lt: end },
      },
      include: { patient: { select: { name: true } } },
      orderBy: { slotAt: 'asc' },
    });

    const invoices = appts
      .map((a) => {
        const inv = parseInvoiceMeta(a.meta);
        if (!inv) return null;
        return {
          id: inv.invoiceId,
          patient: a.patient.name,
          amountBdt: inv.amountBdt,
          paid: inv.paid,
          time: a.slotAt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
        };
      })
      .filter(Boolean) as Array<{ id: string; patient: string; amountBdt: number; paid: boolean; time: string }>;

    const collected = invoices.filter((i) => i.paid).reduce((s, i) => s + i.amountBdt, 0);
    const pendingAmt = invoices.filter((i) => !i.paid).reduce((s, i) => s + i.amountBdt, 0);
    const byStatus = {
      confirmed: appts.filter((a) => a.status === 'confirmed').length,
      completed: appts.filter((a) => a.status === 'completed').length,
      cancelled: appts.filter((a) => a.status === 'cancelled').length,
      noShow: appts.filter((a) => a.status === 'no_show').length,
      pending: appts.filter((a) => a.status === 'pending').length,
    };

    const labCount = await prisma.labOrder.count({
      where: { organizationId: request.user.orgId, createdAt: { gte: start, lt: end } },
    }).catch(() => 0);
    const pharmacyDispensed = await prisma.pharmacyOrder.count({
      where: { organizationId: request.user.orgId, status: 'dispensed', fulfilledAt: { gte: start, lt: end } },
    }).catch(() => 0);

    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const dateLabel = start.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const invoiceRows = invoices
      .map(
        (i) =>
          `<tr><td>${esc(i.time)}</td><td>${esc(i.id)}</td><td>${esc(i.patient)}</td><td>৳ ${i.amountBdt.toLocaleString('en-BD')}</td><td>${i.paid ? 'Paid' : 'Pending'}</td></tr>`,
      )
      .join('');

    const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8" /><title>Day-end report</title>
<style>
  body { font-family: system-ui, sans-serif; max-width: 800px; margin: 32px auto; padding: 0 20px; color: #111; }
  h1 { font-size: 22px; margin: 0 0 4px; }
  .sub { color: #666; margin-bottom: 20px; }
  .kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin: 16px 0 24px; }
  .kpi { border: 1px solid #ddd; border-radius: 8px; padding: 12px; }
  .kpi .v { font-size: 20px; font-weight: 700; }
  .kpi .l { font-size: 12px; color: #666; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { border: 1px solid #ddd; padding: 8px 10px; text-align: left; }
  th { background: #f5f7f9; }
  @media print { body { margin: 0; } .noprint { display: none; } }
</style></head><body>
  <h1>Day-end collection report</h1>
  <div class="sub">${esc(org?.name ?? 'Clinic')} · ${esc(dateLabel)}</div>
  <div class="kpis">
    <div class="kpi"><div class="v">৳ ${collected.toLocaleString('en-BD')}</div><div class="l">Collected</div></div>
    <div class="kpi"><div class="v">৳ ${pendingAmt.toLocaleString('en-BD')}</div><div class="l">Pending</div></div>
    <div class="kpi"><div class="v">${invoices.length}</div><div class="l">Invoices</div></div>
    <div class="kpi"><div class="v">${byStatus.completed}</div><div class="l">Completed visits</div></div>
    <div class="kpi"><div class="v">${byStatus.noShow}</div><div class="l">No-shows</div></div>
    <div class="kpi"><div class="v">${labCount} / ${pharmacyDispensed}</div><div class="l">Labs / Rx dispensed</div></div>
  </div>
  <h2 style="font-size:16px">Appointments today · ${appts.length} total (${byStatus.confirmed} confirmed · ${byStatus.pending} pending · ${byStatus.cancelled} cancelled)</h2>
  <h2 style="font-size:16px;margin-top:24px">Invoices</h2>
  ${
    invoices.length === 0
      ? '<p style="color:#666">No invoices recorded today.</p>'
      : `<table><thead><tr><th>Time</th><th>Invoice</th><th>Patient</th><th>Amount</th><th>Status</th></tr></thead><tbody>${invoiceRows}</tbody></table>`
  }
  <p class="noprint" style="margin-top:24px"><button onclick="window.print()">Print</button></p>
  <script>window.onload=()=>{window.print();}</script>
</body></html>`;

    return reply.header('Content-Type', 'text/html; charset=utf-8').send(html);
  });
}
