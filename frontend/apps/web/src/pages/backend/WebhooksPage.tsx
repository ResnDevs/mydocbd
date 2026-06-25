import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, PageHeader, useToast } from '@connected-care/ui';
import { BackendPortal } from '../../layouts/BackendPortal';
import { usePortalT } from '../../context/PortalI18nContext';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';

type WebhookRow = {
  url: string;
  events: string[];
  secret?: string;
  enabled?: boolean;
};

const EVENTS = [
  'prescription.issued',
  'appointment.confirmed',
  'payment.success',
  'patient.registered',
  'blood.request.created',
  'blood.contact.created',
] as const;

export default function WebhooksPage() {
  const t = usePortalT();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [rows, setRows] = useState<WebhookRow[]>([]);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['integrations'],
    queryFn: () =>
      apiFetch<{ webhooks?: Array<{ url: string; events: string[]; enabled: boolean; secretMasked?: string }> }>(
        '/integrations',
      ),
  });

  useEffect(() => {
    if (data?.webhooks) {
      setRows(
        data.webhooks.length
          ? data.webhooks.map((w) => ({ url: w.url, events: w.events, enabled: w.enabled }))
          : [{ url: '', events: ['prescription.issued'], enabled: true }],
      );
    }
  }, [data?.webhooks]);

  const save = useMutation({
    mutationFn: () =>
      apiFetch('/integrations/webhooks', {
        method: 'PUT',
        body: JSON.stringify({ webhooks: rows.filter((r) => r.url.trim()) }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['integrations'] });
      showToast('Webhooks saved');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Save failed'),
  });

  const updateRow = (idx: number, patch: Partial<WebhookRow>) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  return (
    <BackendPortal activePage="webhooks" title={t('webhooks.title', 'Outbound webhooks')}>
      <PageHeader title={t('webhooks.title', 'Outbound webhooks')} subtitle={t('webhooks.subtitle', 'POST JSON to external URLs on clinic events')} />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        <Card>
          <div className="card-h"><h3>{t('webhooks.endpoints', 'Endpoints')}</h3></div>
          <div style={{ padding: 20, display: 'grid', gap: 16 }}>
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>
              Payload shape: <code>{`{ event, orgId, at, data }`}</code>. Optional HMAC in <code>X-CC-Signature</code> when secret is set.
            </p>
            {rows.map((row, idx) => (
              <div key={idx} style={{ border: '1px solid var(--color-border)', borderRadius: 8, padding: 14, display: 'grid', gap: 10 }}>
                <input className="input" placeholder="https://your-emr.example/hooks/cc" value={row.url} onChange={(e) => updateRow(idx, { url: e.target.value })} />
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {EVENTS.map((ev) => (
                    <label key={ev} style={{ fontSize: 12, display: 'flex', gap: 6, alignItems: 'center' }}>
                      <input
                        type="checkbox"
                        checked={row.events.includes(ev)}
                        onChange={(e) => {
                          const events = e.target.checked ? [...row.events, ev] : row.events.filter((x) => x !== ev);
                          updateRow(idx, { events });
                        }}
                      />
                      {ev}
                    </label>
                  ))}
                </div>
                <input className="input" placeholder="Signing secret (optional)" type="password" value={row.secret ?? ''} onChange={(e) => updateRow(idx, { secret: e.target.value })} />
              </div>
            ))}
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRows((r) => [...r, { url: '', events: ['prescription.issued'], enabled: true }])}>
                + {t('webhooks.addEndpoint', 'Add endpoint')}
              </button>
              <button type="button" className="btn btn-primary btn-sm" disabled={save.isPending} onClick={() => save.mutate()}>
                {t('webhooks.save', 'Save webhooks')}
              </button>
            </div>
          </div>
        </Card>
      </PageState>
    </BackendPortal>
  );
}
