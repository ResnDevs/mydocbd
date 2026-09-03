/** Print a thermal-style queue ticket for the waiting room. */
export function printQueueTicket(opts: {
  token: string;
  patientName: string;
  chamberName?: string;
  doctorName?: string;
  meta?: string;
}) {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const w = window.open('', '_blank', 'noopener,noreferrer,width=360,height=520');
  if (!w) return;
  const when = new Date().toLocaleString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  const body = w.document.createElement('div');
  body.innerHTML = `<div class="slip">
    <div class="brand">MyDocBD Queue</div>
    <div class="token">${esc(opts.token)}</div>
    <div class="name">${esc(opts.patientName)}</div>
    <div class="meta">
      ${opts.chamberName ? `${esc(opts.chamberName)}<br/>` : ''}
      ${opts.doctorName ? `Dr. ${esc(opts.doctorName)}<br/>` : ''}
      ${opts.meta ? `${esc(opts.meta)}<br/>` : ''}
      ${esc(when)}
    </div>
    <div class="foot">Please wait to be called · Keep this ticket</div>
  </div>`;
  const style = w.document.createElement('style');
  style.textContent = `
  body { font-family: ui-sans-serif, system-ui, sans-serif; margin: 0; padding: 24px; color: #111; }
  .slip { width: 280px; margin: 0 auto; text-align: center; border: 1px dashed #999; padding: 20px 16px; }
  .brand { font-size: 12px; letter-spacing: .08em; text-transform: uppercase; color: #666; }
  .token { font-size: 56px; font-weight: 800; line-height: 1; margin: 12px 0 8px; letter-spacing: -0.03em; }
  .name { font-size: 16px; font-weight: 700; }
  .meta { font-size: 12px; color: #555; margin-top: 6px; line-height: 1.45; }
  .foot { margin-top: 16px; font-size: 11px; color: #888; }`;
  w.document.title = `Token ${opts.token}`;
  w.document.head.appendChild(style);
  w.document.body.appendChild(body);
  w.focus();
  setTimeout(() => {
    w.print();
    setTimeout(() => w.close(), 400);
  }, 150);
}
