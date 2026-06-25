import { useEffect, useState } from 'react';
import { Badge, Card, PageHeader } from '@connected-care/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BackendPortal } from '../../layouts/BackendPortal';
import { PageState } from '../../components/PageState';
import { usePortalT } from '../../context/PortalI18nContext';
import { apiFetch } from '../../lib/api';

type IntegrationSms = {
  provider: string;
  senderId: string;
  apiUrl?: string;
  apiKeyMasked?: string;
  configured: boolean;
};

export default function SmsGatewayPage() {
  const t = usePortalT();
  const qc = useQueryClient();
  const [provider, setProvider] = useState<'demo' | 'ssl_wireless' | 'bulksms_bd'>('demo');
  const [senderId, setSenderId] = useState('ConnectedCare');
  const [apiKey, setApiKey] = useState('');
  const [apiUrl, setApiUrl] = useState('');
  const [testContact, setTestContact] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<string | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['integrations'],
    queryFn: () => apiFetch<{ sms: IntegrationSms }>('/integrations'),
  });

  useEffect(() => {
    if (!data?.sms) return;
    const p = data.sms.provider;
    if (p === 'demo' || p === 'ssl_wireless' || p === 'bulksms_bd') setProvider(p);
    setSenderId(data.sms.senderId);
    if (data.sms.apiUrl) setApiUrl(data.sms.apiUrl);
  }, [data]);

  const save = useMutation({
    mutationFn: () =>
      apiFetch('/integrations/sms', {
        method: 'PUT',
        body: JSON.stringify({ provider, senderId, apiKey: apiKey || undefined, apiUrl: apiUrl || undefined }),
      }),
    onSuccess: () => {
      setSaved('SMS gateway settings saved');
      qc.invalidateQueries({ queryKey: ['integrations'] });
    },
  });

  const test = useMutation({
    mutationFn: () => {
      const body = testContact.includes('@') ? { email: testContact } : { phone: testContact.replace(/\s/g, '') };
      return apiFetch<{ ok: boolean; message?: string }>('/integrations/sms/test', {
        method: 'POST',
        body: JSON.stringify(body),
      });
    },
    onSuccess: (res) => setTestResult(res.message ?? 'Test message sent'),
    onError: (e) => setTestResult(e instanceof Error ? e.message : 'Test failed'),
  });

  return (
    <BackendPortal activePage="sms" title="SMS Gateway">
      <PageHeader
        title={t('sms.title', 'SMS gateway')}
        subtitle={t('sms.subtitle', 'Prescription alerts, OTP, and appointment reminders — connect your SMS provider.')}
      />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        {data && (
          <div style={{ display: 'grid', gap: 20, maxWidth: 640 }}>
            <Card>
              <div style={{ padding: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h3 style={{ margin: 0 }}>{data.sms.provider}</h3>
                  <p className="muted" style={{ margin: '4px 0 0', fontSize: 13 }}>
                    Sender ID: <b>{data.sms.senderId}</b>
                  </p>
                </div>
                <Badge variant={data.sms.configured ? 'success' : 'orange'}>
                  {data.sms.configured ? t('common.connected', 'Connected') : t('common.demoMode', 'Demo mode')}
                </Badge>
              </div>
            </Card>

            <Card>
              <form
                style={{ padding: 24, display: 'grid', gap: 14 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  setSaved(null);
                  save.mutate();
                }}
              >
                <h3 style={{ margin: 0 }}>{t('sms.providerSettings', 'SMS provider settings')}</h3>
                <label>
                  <span className="muted" style={{ fontSize: 12 }}>Provider</span>
                  <select className="input" value={provider} onChange={(e) => setProvider(e.target.value as typeof provider)}>
                    <option value="demo">Demo (console log)</option>
                    <option value="ssl_wireless">SSL Wireless</option>
                    <option value="bulksms_bd">BulkSMS BD</option>
                  </select>
                </label>
                <label>
                  <span className="muted" style={{ fontSize: 12 }}>Sender ID</span>
                  <input className="input" value={senderId} onChange={(e) => setSenderId(e.target.value)} required />
                </label>
                <label>
                  <span className="muted" style={{ fontSize: 12 }}>API key</span>
                  <input
                    className="input"
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder={data.sms.apiKeyMasked ?? 'Optional for demo'}
                  />
                </label>
                <label>
                  <span className="muted" style={{ fontSize: 12 }}>API URL (optional)</span>
                  <input className="input" value={apiUrl} onChange={(e) => setApiUrl(e.target.value)} placeholder="https://..." />
                </label>
                {saved && <p style={{ color: '#166534', margin: 0, fontSize: 13 }}>{saved}</p>}
                <button type="submit" className="btn btn-primary" disabled={save.isPending}>
                  {save.isPending ? t('common.saving', 'Saving…') : t('common.save', 'Save SMS settings')}
                </button>
              </form>
            </Card>

            <Card>
              <div style={{ padding: 24, display: 'grid', gap: 12 }}>
                <h3 style={{ margin: 0 }}>Send test message</h3>
                <label>
                  <span className="muted" style={{ fontSize: 12 }}>Mobile number or email</span>
                  <input
                    className="input"
                    value={testContact}
                    onChange={(e) => setTestContact(e.target.value)}
                    placeholder="01XXXXXXXXX or you@email.com"
                  />
                </label>
                {testResult && <p style={{ margin: 0, fontSize: 13 }}>{testResult}</p>}
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={!testContact || test.isPending}
                  onClick={() => {
                    setTestResult(null);
                    test.mutate();
                  }}
                >
                  {test.isPending ? 'Sending…' : 'Send test'}
                </button>
              </div>
            </Card>
          </div>
        )}
      </PageState>
    </BackendPortal>
  );
}
