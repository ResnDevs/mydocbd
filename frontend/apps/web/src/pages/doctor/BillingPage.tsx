import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { DoctorPortal } from '../../layouts/DoctorPortal';
import { PageState } from '../../components/PageState';
import { usePortalT } from '../../context/PortalI18nContext';
import { apiFetch } from '../../lib/api';
import { openHtmlReceipt } from '../../lib/openReceipt';

type Gateway = 'sslcommerz' | 'bkash' | 'nagad' | 'rocket' | 'portwallet' | 'sslecommerce';

export default function BillingPage() {
  const t = usePortalT();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [gateway, setGateway] = useState<Gateway>('sslcommerz');

  useEffect(() => {
    const tranId = searchParams.get('tran_id') ?? searchParams.get('paymentID');
    const gw = searchParams.get('gateway') as Gateway | null;
    if (!tranId) return;
    void (async () => {
      try {
        const payload: Record<string, string | boolean | undefined> = {
          tranId,
          gateway: gw ?? undefined,
          paymentRefId: searchParams.get('payment_ref_id') ?? searchParams.get('paymentRefId') ?? undefined,
          transactionId:
            searchParams.get('transaction_id') ??
            searchParams.get('trx_id') ??
            searchParams.get('paymentID') ??
            undefined,
          valId: searchParams.get('val_id') ?? undefined,
        };
        const isDemoReturn = searchParams.get('demo') === '1' || window.location.pathname.includes('-demo');
        if (isDemoReturn) payload.demoMode = true;

        await apiFetch('/billing/confirm', { method: 'POST', body: JSON.stringify(payload) });
        qc.invalidateQueries({ queryKey: ['billing-subscription'] });
        qc.invalidateQueries({ queryKey: ['billing-payments'] });
        const labels: Record<string, string> = {
          bkash: 'bKash',
          nagad: 'Nagad',
          rocket: 'Rocket',
          sslcommerz: 'SSL Commerz',
        };
        const label = gw && labels[gw] ? labels[gw] : 'Payment';
        showToast(`${label} recorded — subscription activated`);
      } catch (e) {
        showToast(e instanceof Error ? e.message : 'Could not confirm payment');
      } finally {
        setSearchParams({}, { replace: true });
      }
    })();
  }, [searchParams, setSearchParams, qc, showToast]);

  const { data: plans = [], isLoading: plansLoading } = useQuery({
    queryKey: ['billing-plans'],
    queryFn: () => apiFetch<Array<{ id: string; name: string; priceLabel: string; priceBdt: number; features: string[] }>>('/billing/plans'),
  });

  const { data: methods } = useQuery({
    queryKey: ['billing-methods'],
    queryFn: () => apiFetch<{ methods: Array<{ id: Gateway; label: string; configured: boolean; enabled: boolean }> }>('/billing/methods'),
  });

  const { data: sub, isLoading: subLoading } = useQuery({
    queryKey: ['billing-subscription'],
    queryFn: () =>
      apiFetch<{
        status: string;
        renewsAt: string | null;
        plan: { id: string; name: string; priceBdt: number; features: string[] } | null;
      }>('/billing/subscription'),
  });

  const { data: payments = [] } = useQuery({
    queryKey: ['billing-payments'],
    queryFn: () =>
      apiFetch<Array<{ id: string; tranId: string; amountBdt: number; status: string; paidAt: string | null; createdAt: string }>>(
        '/billing/payments',
      ),
  });

  const pay = useMutation({
    mutationFn: (planId: string) =>
      apiFetch<{ gatewayUrl?: string; demoMode?: boolean; tranId?: string; error?: { code: string; message: string } }>(
        '/billing/pay',
        { method: 'POST', body: JSON.stringify({ planId, gateway }) },
      ),
    onSuccess: async (res) => {
      if (res.gatewayUrl && !res.demoMode) {
        window.location.href = res.gatewayUrl;
        return;
      }
      if (res.demoMode && res.tranId) {
        await apiFetch('/billing/demo-complete', { method: 'POST', body: JSON.stringify({ tranId: res.tranId }) });
        qc.invalidateQueries({ queryKey: ['billing-subscription'] });
        qc.invalidateQueries({ queryKey: ['billing-payments'] });
        showToast(`Demo ${gateway} payment recorded — subscription activated`);
        return;
      }
      if (res.gatewayUrl && res.demoMode) {
        window.open(res.gatewayUrl, '_blank');
        if (res.tranId) {
          await apiFetch('/billing/demo-complete', { method: 'POST', body: JSON.stringify({ tranId: res.tranId }) });
          qc.invalidateQueries({ queryKey: ['billing-subscription'] });
          qc.invalidateQueries({ queryKey: ['billing-payments'] });
          showToast('Demo payment completed');
        }
        return;
      }
      showToast(res.error?.message ?? 'Payment could not start');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Payment failed'),
  });

  const loading = plansLoading || subLoading;
  const availableMethods = methods?.methods.filter((m) => m.enabled || m.id === 'sslcommerz') ?? [
    { id: 'sslcommerz' as Gateway, label: 'SSL Commerz', configured: false, enabled: true },
  ];

  return (
    <DoctorPortal activePage="billing" title="Subscription">
      <PageHeader
        title={t('billing.title', 'Subscription & billing')}
        subtitle={
          sub?.plan
            ? `${sub.plan.name} · ${sub.status}${sub.renewsAt ? ` · Renews ${new Date(sub.renewsAt).toLocaleDateString()}` : ''}`
            : 'Choose a plan for your clinic'
        }
      />
      <PageState loading={loading}>
        <div style={{ marginBottom: 16, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {availableMethods.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`chip${gateway === m.id ? ' active' : ''}`}
              onClick={() => setGateway(m.id)}
            >
              {m.label}
              {!m.configured && m.id !== 'sslcommerz' && ' (demo)'}
            </button>
          ))}
        </div>
        <div className="grid-2" style={{ marginBottom: 18 }}>
          {plans.map((p) => (
            <div
              key={p.id}
              className="card"
              style={{ border: sub?.plan?.id === p.id ? '2px solid var(--color-primary)' : undefined }}
            >
              <div className="card-h">
                <h3>{p.name}</h3>
                {sub?.plan?.id === p.id && <Badge variant="success">Current</Badge>}
              </div>
              <div style={{ padding: 20 }}>
                <div style={{ fontSize: 28, fontWeight: 700 }}>{p.priceLabel}</div>
                <ul style={{ marginTop: 12, paddingLeft: 18, fontSize: 13.5 }}>
                  {(Array.isArray(p.features) ? p.features : []).map((f) => (
                    <li key={String(f)}>{String(f)}</li>
                  ))}
                </ul>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ marginTop: 16 }}
                  disabled={pay.isPending || sub?.plan?.id === p.id}
                  onClick={() => pay.mutate(p.id)}
                >
                  {sub?.plan?.id === p.id ? 'Current plan' : `Pay with ${availableMethods.find((m) => m.id === gateway)?.label ?? gateway}`}
                </button>
              </div>
            </div>
          ))}
        </div>
        <Card>
          <div className="card-h">
            <h3>Payment history</h3>
          </div>
          {payments.length === 0 ? (
            <p className="muted" style={{ padding: 20 }}>
              No payments yet
            </p>
          ) : (
            payments.map((r) => (
              <div key={r.id} style={{ display: 'flex', alignItems: 'center', padding: '12px 20px', borderBottom: '1px solid var(--color-border)', gap: 12 }}>
                <span style={{ flex: 1 }}>{new Date(r.createdAt).toLocaleDateString()}</span>
                <span>৳{r.amountBdt.toLocaleString()}</span>
                <Badge variant={r.status === 'success' ? 'success' : r.status === 'pending' ? 'yellow' : 'danger'}>{r.status}</Badge>
                {r.status === 'success' && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => void openHtmlReceipt(`/billing/payments/${r.id}/receipt`).catch(() => showToast('Could not open receipt'))}
                  >
                    Receipt / PDF
                  </button>
                )}
              </div>
            ))
          )}
        </Card>
        <p className="muted" style={{ fontSize: 12, marginTop: 12 }}>
          SSL Commerz, bKash, Nagad, and Rocket — configure gateways in Backend console. Patients are never billed.
        </p>
      </PageState>
    </DoctorPortal>
  );
}
