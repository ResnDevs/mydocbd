import { useEffect, useState } from 'react';
import { Badge, Card, PageHeader } from '@connected-care/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BackendPortal } from '../../layouts/BackendPortal';
import { PageState } from '../../components/PageState';
import { usePortalT } from '../../context/PortalI18nContext';
import { apiFetch } from '../../lib/api';

type IntegrationEmail = {
  host: string;
  port: number;
  user: string;
  from: string;
  passwordMasked?: string;
  configured: boolean;
};

export default function EmailGatewayPage() {
  const t = usePortalT();
  const qc = useQueryClient();
  const [host, setHost] = useState('');
  const [port, setPort] = useState(587);
  const [user, setUser] = useState('');
  const [password, setPassword] = useState('');
  const [from, setFrom] = useState('MyDocBD <noreply@mydocbd.resndevs.com>');
  const [testEmail, setTestEmail] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<string | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['integrations'],
    queryFn: () => apiFetch<{ email: IntegrationEmail }>('/integrations'),
  });

  useEffect(() => {
    if (!data?.email) return;
    setHost(data.email.host);
    setPort(data.email.port);
    setUser(data.email.user);
    setFrom(data.email.from);
  }, [data]);

  const save = useMutation({
    mutationFn: () =>
      apiFetch('/integrations/email', {
        method: 'PUT',
        body: JSON.stringify({ host, port, user, password: password || 'unchanged', from }),
      }),
    onSuccess: () => {
      setSaved('Email gateway settings saved');
      qc.invalidateQueries({ queryKey: ['integrations'] });
    },
  });

  const test = useMutation({
    mutationFn: () =>
      apiFetch<{ ok: boolean }>('/integrations/email/test', {
        method: 'POST',
        body: JSON.stringify({ email: testEmail }),
      }),
    onSuccess: () => setTestResult('Test email sent'),
    onError: (e) => setTestResult(e instanceof Error ? e.message : 'Test failed'),
  });

  return (
    <BackendPortal activePage="email" title="Email Gateway">
      <PageHeader title={t('email.title', 'Email gateway')} subtitle={t('email.subtitle', 'SMTP for OTP, password reset, and transactional email')} />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        {data && (
          <div style={{ display: 'grid', gap: 20, maxWidth: 640 }}>
            <Card>
              <div style={{ padding: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h3 style={{ margin: 0 }}>SMTP</h3>
                  <p className="muted" style={{ margin: '4px 0 0', fontSize: 13 }}>
                    From: <b>{data.email.from || '—'}</b>
                  </p>
                </div>
                <Badge variant={data.email.configured ? 'success' : 'orange'}>
                  {data.email.configured ? 'Connected' : 'Not configured'}
                </Badge>
              </div>
            </Card>
            <Card>
              <form
                style={{ padding: 24, display: 'grid', gap: 14 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  setSaved(null);
                  if (!host.trim() || !user.trim() || !from.trim()) {
                    setSaved('Host, user, and from address are required');
                    return;
                  }
                  if (!password && !data.email.configured) {
                    setSaved('Enter the SMTP password to connect email');
                    return;
                  }
                  save.mutate();
                }}
              >
                <h3 style={{ margin: 0 }}>SMTP settings</h3>
                {saved && (
                  <p className={saved.includes('saved') ? 'muted' : 'auth-error'} style={{ margin: 0, fontSize: 13 }}>
                    {saved}
                  </p>
                )}
                <label>
                  <span className="muted" style={{ fontSize: 12 }}>Host</span>
                  <input className="input" value={host} onChange={(e) => setHost(e.target.value)} required />
                </label>
                <label>
                  <span className="muted" style={{ fontSize: 12 }}>Port</span>
                  <input className="input" type="number" value={port} onChange={(e) => setPort(Number(e.target.value))} />
                </label>
                <label>
                  <span className="muted" style={{ fontSize: 12 }}>Username</span>
                  <input className="input" value={user} onChange={(e) => setUser(e.target.value)} />
                </label>
                <label>
                  <span className="muted" style={{ fontSize: 12 }}>Password</span>
                  <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={data.email.passwordMasked ?? 'SMTP password'} />
                </label>
                <label>
                  <span className="muted" style={{ fontSize: 12 }}>From address</span>
                  <input className="input" value={from} onChange={(e) => setFrom(e.target.value)} />
                </label>
                {saved && <p style={{ color: '#166534', margin: 0, fontSize: 13 }}>{saved}</p>}
                <button type="submit" className="btn btn-primary" disabled={save.isPending}>Save email settings</button>
              </form>
            </Card>
            <Card>
              <div style={{ padding: 24, display: 'grid', gap: 12 }}>
                <h3 style={{ margin: 0 }}>Send test email</h3>
                <input className="input" value={testEmail} onChange={(e) => setTestEmail(e.target.value)} placeholder="you@email.com" />
                {testResult && <p style={{ margin: 0, fontSize: 13 }}>{testResult}</p>}
                <button type="button" className="btn btn-secondary" disabled={!testEmail || test.isPending} onClick={() => test.mutate()}>
                  Send test
                </button>
              </div>
            </Card>
          </div>
        )}
      </PageState>
    </BackendPortal>
  );
}
