import { useState } from 'react';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AdminPortal } from '../../layouts/AdminPortal';
import { PageState } from '../../components/PageState';
import { usePortalT } from '../../context/PortalI18nContext';
import { apiFetch } from '../../lib/api';
import { getSession } from '../../lib/session';

export default function GatewayPage() {
  const t = usePortalT();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const isPlatform = getSession()?.user?.orgSlug === 'connected-care-platform';
  const [storeId, setStoreId] = useState('');
  const [storePassword, setStorePassword] = useState('');
  const [sandbox, setSandbox] = useState(true);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['gateway', isPlatform ? 'integrations' : 'billing'],
    queryFn: () =>
      isPlatform
        ? apiFetch<{ payment: { provider: string; configured: boolean; sandbox: boolean; storeIdMasked?: string } }>('/integrations').then((r) => ({
            provider: r.payment.provider,
            configured: r.payment.configured,
            sandbox: r.payment.sandbox,
            storeIdMasked: r.payment.storeIdMasked,
          }))
        : apiFetch<{ provider: string; configured: boolean; sandbox: boolean; storeIdMasked?: string | null }>('/billing/gateway'),
  });

  const save = useMutation({
    mutationFn: () =>
      apiFetch('/integrations/payment', {
        method: 'PUT',
        body: JSON.stringify({ storeId, storePassword, sandbox }),
      }),
    onSuccess: () => {
      showToast('Payment gateway saved');
      setStorePassword('');
      qc.invalidateQueries({ queryKey: ['gateway'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Save failed'),
  });

  return (
    <AdminPortal activePage="gateway" title="Payment Gateway">
      <PageHeader title={t('gateway.title', 'Payment gateway')} subtitle={t('gateway.subtitle', 'SSL Commerz · Bangladesh')} />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        {data && (
          <div style={{ display: 'grid', gap: 20, maxWidth: 640 }}>
            <Card>
              <div style={{ padding: 24, display: 'grid', gap: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <h3 style={{ margin: 0 }}>{data.provider}</h3>
                    <p className="muted" style={{ margin: '4px 0 0', fontSize: 13 }}>
                      {t('gateway.hint', 'Doctors and clinic organizations pay subscription fees. Patients are never billed.')}
                    </p>
                  </div>
                  <Badge variant={data.configured ? 'success' : 'orange'}>{data.configured ? t('common.configured', 'Configured') : t('common.notConfigured', 'Not configured')}</Badge>
                </div>
                <div className="grid-2">
                  <div><span className="muted">{t('common.mode', 'Mode')}</span><div><b>{data.sandbox ? t('common.sandbox', 'Sandbox') : t('common.live', 'Live')}</b></div></div>
                  <div><span className="muted">Store ID</span><div><b>{data.storeIdMasked ?? '—'}</b></div></div>
                </div>
                {!data.configured && !isPlatform && (
                  <div className="mcard" style={{ padding: 14, background: 'var(--tint-yellow)' }}>
                    <p style={{ margin: 0, fontSize: 13 }}>
                      Platform admin can configure credentials at <a href="/backend/gateway">Backend console → Payment gateway</a>.
                    </p>
                  </div>
                )}
              </div>
            </Card>

            {isPlatform && (
              <Card>
                <form
                  style={{ padding: 24, display: 'grid', gap: 14 }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    save.mutate();
                  }}
                >
                  <h3 style={{ margin: 0 }}>{t('gateway.connectSsl', 'Connect SSL Commerz')}</h3>
                  <label>
                    <span className="muted" style={{ fontSize: 12 }}>Store ID</span>
                    <input className="input" value={storeId} onChange={(e) => setStoreId(e.target.value)} required />
                  </label>
                  <label>
                    <span className="muted" style={{ fontSize: 12 }}>Store password</span>
                    <input className="input" type="password" value={storePassword} onChange={(e) => setStorePassword(e.target.value)} required />
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input type="checkbox" checked={sandbox} onChange={(e) => setSandbox(e.target.checked)} />
                    {t('gateway.sandboxMode', 'Sandbox mode')}
                  </label>
                  <button type="submit" className="btn btn-primary" disabled={save.isPending}>
                    {save.isPending ? t('common.saving', 'Saving…') : t('common.saveConnect', 'Save & connect')}
                  </button>
                </form>
              </Card>
            )}
          </div>
        )}
      </PageState>
    </AdminPortal>
  );
}
