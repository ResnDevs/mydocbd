import { Badge, Card, PageHeader } from '@connected-care/ui';
import { useQuery } from '@tanstack/react-query';
import { AdminPortal } from '../../layouts/AdminPortal';
import { PageState } from '../../components/PageState';
import { CashierShiftCard } from '../../components/CashierShiftCard';
import { InvoicesCard } from '../../components/InvoicesCard';
import { apiFetch } from '../../lib/api';
import { useAdminDashboard } from '../../hooks/clinical';

export default function BillingPage() {
  const { data: dash, isLoading: dashLoading, error: dashError, refetch: refetchDash } = useAdminDashboard();
  const { data: sub, isLoading: subLoading, error: subError, refetch: refetchSub } = useQuery({
    queryKey: ['billing-subscription'],
    queryFn: () =>
      apiFetch<{
        status: string;
        renewsAt: string | null;
        plan: { name: string; priceBdt: number } | null;
      }>('/billing/subscription'),
  });
  const { data: payments = [], isLoading: payLoading, error: payError, refetch: refetchPay } = useQuery({
    queryKey: ['billing-payments'],
    queryFn: () =>
      apiFetch<Array<{ id: string; tranId: string; amountBdt: number; status: string; paidAt: string | null; createdAt: string }>>(
        '/billing/payments',
      ),
  });

  const loading = dashLoading || subLoading || payLoading;
  const error = dashError ?? subError ?? payError;
  const refetch = () => {
    void refetchDash();
    void refetchSub();
    void refetchPay();
  };

  const totalPaid = payments.filter((p) => p.status === 'success').reduce((s, p) => s + p.amountBdt, 0);

  return (
    <AdminPortal activePage="billing" title="Billing & Revenue">
      <PageHeader title="Billing &amp; revenue" subtitle={dash?.subtitle ?? 'Organization billing overview'} />
      <CashierShiftCard />
      <InvoicesCard />
      <PageState loading={loading} error={error} onRetry={refetch}>
        {dash && (
          <>
            <div className="grid-3" style={{ marginBottom: 20 }}>
              <Card>
                <div style={{ padding: 20 }}>
                  <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>Current plan</div>
                  <div style={{ fontWeight: 700, fontSize: 18 }}>{sub?.plan?.name ?? 'No plan'}</div>
                  {sub?.plan && <div className="muted" style={{ fontSize: 13 }}>৳{sub.plan.priceBdt.toLocaleString()}/mo</div>}
                  <div style={{ marginTop: 10 }}>
                    <Badge variant={sub?.status === 'active' ? 'success' : 'yellow'}>
                      {sub?.status ?? 'none'}
                    </Badge>
                  </div>
                  {sub?.renewsAt && (
                    <p className="muted" style={{ fontSize: 12, margin: '10px 0 0' }}>
                      Renews {new Date(sub.renewsAt).toLocaleDateString()}
                    </p>
                  )}
                </div>
              </Card>
              <Card>
                <div style={{ padding: 20 }}>
                  <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>Successful payments</div>
                  <div style={{ fontWeight: 700, fontSize: 18 }}>৳{totalPaid.toLocaleString()}</div>
                  <div className="muted" style={{ fontSize: 13 }}>{payments.filter((p) => p.status === 'success').length} transactions</div>
                </div>
              </Card>
              <Card>
                <div style={{ padding: 20 }}>
                  <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>Total prescriptions</div>
                  <div style={{ fontWeight: 700, fontSize: 18 }}>
                    {dash.kpis.find((k) => k.label === 'Prescriptions')?.value ?? '—'}
                  </div>
                  <div className="muted" style={{ fontSize: 13 }}>Across all branches</div>
                </div>
              </Card>
            </div>

            <div style={{ marginBottom: 20 }}>
            <Card>
              <div className="card-h">
                <h3>Prescriptions by branch</h3>
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--color-border)' }}>
                    <th style={{ padding: '14px 20px', textAlign: 'left' }}>Branch</th>
                    <th>Volume</th>
                    <th>Share</th>
                  </tr>
                </thead>
                <tbody>
                  {dash.revenueByBranch.map((r) => (
                    <tr key={r.branch} style={{ borderBottom: '1px solid var(--color-border)' }}>
                      <td style={{ padding: '14px 20px', fontWeight: 600 }}>{r.branch}</td>
                      <td>{r.amount}</td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={{ height: 8, width: 120, background: 'var(--color-surface)', borderRadius: 999, overflow: 'hidden' }}>
                            <div style={{ height: '100%', width: `${r.widthPercent}%`, background: r.color, borderRadius: 999 }} />
                          </div>
                          <span className="muted">{r.widthPercent}%</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            </div>

            <Card>
              <div className="card-h">
                <h3>Recent payments</h3>
              </div>
              {payments.length === 0 ? (
                <p className="muted" style={{ padding: 20 }}>No payments recorded yet</p>
              ) : (
                payments.map((p) => (
                  <div key={p.id} style={{ display: 'flex', gap: 12, padding: '12px 20px', borderBottom: '1px solid var(--color-border)' }}>
                    <span style={{ flex: 1 }} className="tnum">{p.tranId}</span>
                    <span>৳{p.amountBdt.toLocaleString()}</span>
                    <Badge variant={p.status === 'success' ? 'success' : 'yellow'}>{p.status}</Badge>
                    <span className="muted" style={{ fontSize: 12 }}>
                      {new Date(p.paidAt ?? p.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                ))
              )}
            </Card>
          </>
        )}
      </PageState>
    </AdminPortal>
  );
}
