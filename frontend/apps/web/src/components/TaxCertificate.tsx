import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card } from '@connected-care/ui';
import { apiFetch } from '../lib/api';

type Certificate = {
  taxYear: string;
  employer: string;
  employee: { id: string; name: string; designation: string; department: string | null; joinedAt: string };
  months: Array<{ period: string; earnedBdt: number; pfBdt: number; taxBdt: number; netBdt: number }>;
  totals: { earnedBdt: number; pfBdt: number; taxBdt: number; netBdt: number };
  issuedAt: string;
};
const taka = (n: number) => `৳${n.toLocaleString('en-BD')}`;
export const currentTaxYear = () => {
  const d = new Date();
  return d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1;
};

/**
 * The salary and tax deducted certificate for a tax year, printable. `path`
 * is the endpoint without its query: an employee's for HR, `/me/...` for the
 * employee themselves.
 */
export function TaxCertificate({ path }: { path: string }) {
  const [year, setYear] = useState(currentTaxYear);
  const cert = useQuery({ queryKey: ['tax-certificate', path, year], queryFn: () => apiFetch<Certificate>(`${path}?year=${year}`), retry: false });
  const c = cert.data;
  const body = useRef<HTMLDivElement>(null);
  // The app's print stylesheet hides the portal for prescriptions, so the
  // certificate prints from a window of its own, with only itself in it.
  const print = () => {
    const w = window.open('', '_blank', 'width=800,height=900');
    if (!w || !body.current) return;
    w.document.write(
      `<!doctype html><html><head><meta charset="utf-8"><title>Tax certificate ${c?.taxYear ?? ''}</title><style>body{font:13px system-ui,sans-serif;padding:32px;color:#111}table{border-collapse:collapse;width:100%;margin:12px 0}td,th{border:1px solid #999;padding:4px 8px;text-align:left}.muted{color:#555}</style></head><body><h2>Salary and tax deducted certificate</h2>${body.current.innerHTML}</body></html>`,
    );
    w.document.close();
    w.focus();
    w.print();
  };
  return (
    <Card>
      <div className="card-h">
        <h3>Salary and tax deducted certificate</h3>
        <span style={{ display: 'flex', gap: 6 }}>
          <select className="input" style={{ width: 120 }} value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {[0, 1, 2, 3].map((back) => {
              const y = currentTaxYear() - back;
              return (
                <option key={y} value={y}>
                  {y}-{String((y + 1) % 100).padStart(2, '0')}
                </option>
              );
            })}
          </select>
          <button type="button" className="btn btn-soft btn-sm" disabled={!c} onClick={print}>
            Print
          </button>
        </span>
      </div>
      <div ref={body} style={{ padding: 16, fontSize: 13, display: 'grid', gap: 8 }}>
        {cert.isError ? <span className="muted">No employee record is linked to this account</span> : null}
        {c ? (
          <>
            <div>
              <strong>{c.employer}</strong> certifies that the salary below was paid to <strong>{c.employee.name}</strong>, {c.employee.designation}
              {c.employee.department ? `, ${c.employee.department}` : ''} (employed since {c.employee.joinedAt}), in the tax year {c.taxYear}, and that the income tax
              shown was deducted at source.
            </div>
            <table className="cc-table">
              <thead>
                <tr>
                  <th>Month</th>
                  <th>Salary earned</th>
                  <th>Provident fund</th>
                  <th>Tax deducted</th>
                  <th>Paid</th>
                </tr>
              </thead>
              <tbody>
                {c.months.map((m) => (
                  <tr key={m.period}>
                    <td>{m.period}</td>
                    <td>{taka(m.earnedBdt)}</td>
                    <td>{taka(m.pfBdt)}</td>
                    <td>{taka(m.taxBdt)}</td>
                    <td>{taka(m.netBdt)}</td>
                  </tr>
                ))}
                <tr>
                  <td>
                    <strong>Total</strong>
                  </td>
                  <td>
                    <strong>{taka(c.totals.earnedBdt)}</strong>
                  </td>
                  <td>
                    <strong>{taka(c.totals.pfBdt)}</strong>
                  </td>
                  <td>
                    <strong>{taka(c.totals.taxBdt)}</strong>
                  </td>
                  <td>
                    <strong>{taka(c.totals.netBdt)}</strong>
                  </td>
                </tr>
              </tbody>
            </table>
            {c.months.length === 0 ? <span className="muted">No approved payroll in this tax year</span> : null}
            <div className="muted">Issued {new Date(c.issuedAt).toLocaleDateString('en-GB')} from approved payroll. Signature and seal of the employer: ____________________</div>
          </>
        ) : null}
      </div>
    </Card>
  );
}
