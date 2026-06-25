export function paymentReceiptHtml(opts: {
  tranId: string;
  orgName: string;
  planName: string;
  status: string;
  paidAt: Date;
  amountBdt: number;
  gateway?: string | null;
}) {
  const { tranId, orgName, planName, status, paidAt, amountBdt, gateway } = opts;
  const rows: [string, string][] = [
    ['Transaction ID', tranId],
    ['Plan', planName],
    ['Status', status],
    ['Date', paidAt.toLocaleString('en-GB')],
    ['Amount', `৳${amountBdt.toLocaleString('en-BD')}`],
  ];
  if (gateway) rows.splice(3, 0, ['Gateway', gateway]);
  return receiptShell(
    `Receipt ${tranId}`,
    'Connected Care — Payment receipt',
    `Subscription payment for ${escapeHtml(orgName)}`,
    rows,
    'This is a computer-generated receipt. Patients are never billed through Connected Care.',
  );
}

export function deskInvoiceReceiptHtml(opts: {
  invoiceId: string;
  patientName: string;
  orgName: string;
  status: string;
  date: string;
  amountBdt: number;
}) {
  const { invoiceId, patientName, orgName, status, date, amountBdt } = opts;
  return receiptShell(
    `Invoice ${invoiceId}`,
    'Connected Care — Clinic invoice',
    escapeHtml(orgName),
    [
      ['Invoice', invoiceId],
      ['Patient', patientName],
      ['Status', status],
      ['Date', date],
      ['Amount', `৳${amountBdt.toLocaleString('en-BD')}`],
    ],
    'Desk invoice issued by clinic staff. For clinic records only.',
  );
}

function escapeHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function receiptShell(
  docTitle: string,
  heading: string,
  subheading: string,
  rows: [string, string][],
  footer: string,
) {
  const tableRows = rows
    .map(([label, value], i) => {
      const isTotal = i === rows.length - 1;
      const cls = isTotal ? ' class="total"' : '';
      return `<tr><th${cls}>${escapeHtml(label)}</th><td${cls}>${escapeHtml(value)}</td></tr>`;
    })
    .join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(docTitle)}</title>
<style>body{font-family:system-ui,sans-serif;max-width:640px;margin:40px auto;padding:24px;color:#252B60}
h1{font-size:22px;margin:0 0 8px}.muted{color:#6B7395;font-size:13px}
.actions{margin:20px 0;display:flex;gap:10px}
.btn{padding:10px 16px;border-radius:8px;border:1px solid #DCE3EA;background:#fff;cursor:pointer;font-size:14px}
.btn-primary{background:#252B60;color:#fff;border-color:#252B60}
table{width:100%;border-collapse:collapse;margin-top:24px}td,th{padding:10px 0;border-bottom:1px solid #DCE3EA;text-align:left;font-size:14px}
.total{font-size:20px;font-weight:700}
@media print{.actions{display:none}}</style></head><body>
<h1>${escapeHtml(heading)}</h1>
<p class="muted">${subheading}</p>
<div class="actions">
  <button type="button" class="btn btn-primary" onclick="window.print()">Print / Save PDF</button>
</div>
<table>${tableRows}</table>
<p class="muted" style="margin-top:32px">${escapeHtml(footer)}</p>
</body></html>`;
}
