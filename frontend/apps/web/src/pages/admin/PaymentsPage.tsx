import { useState } from 'react';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AdminPortal } from '../../layouts/AdminPortal';
import { usePortalT } from '../../context/PortalI18nContext';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';
import { openHtmlReceipt } from '../../lib/openReceipt';
import { getSession } from '../../lib/session';

type PaymentRow = {
  id: string;
  tranId: string;
  amountBdt: number;
  status: string;
  organizationName?: string;
  organizationId?: string;
  planId?: string | null;
  gateway?: string;
  valId?: string | null;
  paidAt: string | null;
  createdAt: string;
};

type VerifyResult = {
  found: boolean;
  tranId?: string;
  localStatus?: string;
  verified: boolean;
  message: string;
};

export default function PaymentsPage() {
  const t = usePortalT();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const isPlatform = getSession()?.user?.orgSlug === 'connected-care-platform';
  const path = isPlatform ? '/platform/payments' : '/billing/payments';
  const [manualTranId, setManualTranId] = useState('');
  const [manualValId, setManualValId] = useState('');
  const [valIds, setValIds] = useState<Record<string, string>>({});
  const [results, setResults] = useState<Record<string, VerifyResult>>({});

  const { data = [], isLoading, error, refetch } = useQuery({
    queryKey: ['payments', path],
    queryFn: () => apiFetch<PaymentRow[]>(path),
  });

  const verify = useMutation({
    // /billing/verify is the platform's: it finds a payment in any clinic. A
    // clinic administrator confirms their own clinic's payment through
    // /billing/confirm, which looks only inside their organisation.
    mutationFn: (payload: { tranId?: string; valId?: string; rowKey: string }) =>
      (isPlatform
        ? apiFetch<VerifyResult>('/billing/verify', {
            method: 'POST',
            body: JSON.stringify({ tranId: payload.tranId, valId: payload.valId }),
          })
        : apiFetch<{ ok: boolean; alreadyConfirmed?: boolean }>('/billing/confirm', {
            method: 'POST',
            body: JSON.stringify({ tranId: payload.tranId, gateway: 'sslcommerz', valId: payload.valId }),
          }).then(
            (res): VerifyResult => ({
              found: true,
              tranId: payload.tranId,
              verified: res.ok,
              message: res.alreadyConfirmed ? 'Payment was already confirmed' : 'Payment verified and subscription updated',
            }),
          )
      ).then((res) => ({ ...res, rowKey: payload.rowKey })),
    onSuccess: (res) => {
      setResults((prev) => ({ ...prev, [res.rowKey]: res }));
      if (res.verified) {
        showToast('Payment verified — subscription updated');
        void qc.invalidateQueries({ queryKey: ['payments'] });
      } else {
        showToast(res.message);
      }
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Verification failed'),
  });

  const runVerify = (rowKey: string, tranId: string, valId?: string) => {
    verify.mutate({ rowKey, tranId, valId: valId || undefined });
  };

  const refund = useMutation({
    mutationFn: (id: string) => apiFetch(`/platform/payments/${id}/refund`, { method: 'POST' }),
    onSuccess: () => {
      showToast('Payment refunded');
      void qc.invalidateQueries({ queryKey: ['payments'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Refund failed'),
  });

  return (
    <AdminPortal activePage="payments" title={t('payments.title', 'Payments')}>
      <PageHeader title={t('payments.title', 'Payments')} subtitle={t('payments.subtitle', 'SSL Commerz transactions — verify pending payments inline')} />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        <Card>
          {data.length === 0 ? (
            <p className="muted" style={{ padding: 20 }}>{t('payments.noPayments', 'No payments recorded')}</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    {isPlatform && <th>Organization</th>}
                    <th>Transaction ID</th>
                    <th>Amount</th>
                    {isPlatform && <th>Gateway</th>}
                    <th>Val ID</th>
                    <th>Status</th>
                    <th>Date</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.map((p) => {
                    const rowKey = p.id;
                    const result = results[rowKey];
                    const valId = valIds[rowKey] ?? p.valId ?? '';
                    const canVerify = p.status !== 'success';

                    return (
                      <tr key={p.id}>
                        {isPlatform && <td><strong>{p.organizationName ?? '—'}</strong></td>}
                        <td className="tnum">{p.tranId}</td>
                        <td>৳{p.amountBdt.toLocaleString()}</td>
                        {isPlatform && <td>{p.gateway ?? '—'}</td>}
                        <td>
                          {canVerify ? (
                            <input
                              className="input"
                              style={{ minWidth: 140, fontSize: 12 }}
                              placeholder="val_id from SSL"
                              value={valId}
                              onChange={(e) => setValIds((prev) => ({ ...prev, [rowKey]: e.target.value }))}
                            />
                          ) : (
                            <span className="tnum muted">{p.valId ?? '—'}</span>
                          )}
                        </td>
                        <td>
                          <Badge variant={p.status === 'success' ? 'success' : 'yellow'}>{p.status}</Badge>
                          {result && (
                            <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>
                              {result.verified ? 'Verified' : result.message}
                            </div>
                          )}
                        </td>
                        <td className="muted" style={{ fontSize: 12 }}>
                          {new Date(p.paidAt ?? p.createdAt).toLocaleString()}
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {canVerify && (
                            <button
                              type="button"
                              className="btn btn-soft btn-sm"
                              disabled={verify.isPending || (!valId && !p.tranId)}
                              onClick={() => runVerify(rowKey, p.tranId, valId || undefined)}
                            >
                              Verify
                            </button>
                          )}
                          {p.status === 'success' && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() =>
                                void openHtmlReceipt(
                                  isPlatform ? `/platform/payments/${p.id}/receipt` : `/billing/payments/${p.id}/receipt`,
                                ).catch(() => showToast('Could not open receipt'))
                              }
                            >
                              Receipt
                            </button>
                          )}
                          {isPlatform && p.status === 'success' && (
                            <button type="button" className="btn btn-ghost btn-sm" disabled={refund.isPending} onClick={() => refund.mutate(p.id)}>
                              Refund
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div style={{ marginTop: 20 }}>
          <Card>
            <div className="card-h"><h3>Manual verification</h3></div>
            <form
              style={{ padding: 20, display: 'grid', gap: 12, maxWidth: 520 }}
              onSubmit={(e) => {
                e.preventDefault();
                runVerify('manual', manualTranId, manualValId || undefined);
              }}
            >
              <label>
                <span className="muted" style={{ fontSize: 12 }}>Transaction ID (tran_id)</span>
                <input className="input" value={manualTranId} onChange={(e) => setManualTranId(e.target.value)} placeholder="CC-..." />
              </label>
              <label>
                <span className="muted" style={{ fontSize: 12 }}>Validation ID (val_id) from SSL Commerz callback</span>
                <input className="input" value={manualValId} onChange={(e) => setManualValId(e.target.value)} placeholder="Required to confirm with gateway" />
              </label>
              {results.manual && (
                <p style={{ margin: 0, fontSize: 13 }}>
                  {results.manual.verified ? '✓ ' : '✗ '}{results.manual.message}
                </p>
              )}
              <button type="submit" className="btn btn-primary" style={{ width: 'fit-content' }} disabled={verify.isPending || (!manualTranId && !manualValId)}>
                {verify.isPending ? 'Verifying…' : 'Verify payment'}
              </button>
            </form>
          </Card>
        </div>
      </PageState>
    </AdminPortal>
  );
}
