import { useEffect, useState } from 'react';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BackendPortal } from '../../layouts/BackendPortal';
import { PageState } from '../../components/PageState';
import { usePortalT } from '../../context/PortalI18nContext';
import { apiFetch } from '../../lib/api';

export default function PushGatewayPage() {
  const t = usePortalT();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [form, setForm] = useState({
    provider: 'demo' as 'demo' | 'fcm',
    serverKey: '',
    serviceAccountJson: '',
    firebaseApiKey: '',
    firebaseAppId: '',
    firebaseMessagingSenderId: '',
    vapidPublicKey: '',
    vapidPrivateKey: '',
  });
  const [testToken, setTestToken] = useState('');
  const [testPlatform, setTestPlatform] = useState<'android' | 'ios'>('android');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['integrations'],
    queryFn: () =>
      apiFetch<{
        push: {
          provider: string;
          vapidPublicKey?: string;
          configured: boolean;
          serviceAccountConfigured?: boolean;
          firebaseApiKey?: string;
          firebaseAppId?: string;
          firebaseMessagingSenderId?: string;
        };
      }>('/integrations'),
  });

  useEffect(() => {
    if (data?.push) {
      setForm((f) => ({
        ...f,
        provider: (data.push.provider as 'demo' | 'fcm') || 'demo',
        vapidPublicKey: data.push.vapidPublicKey ?? '',
        firebaseApiKey: data.push.firebaseApiKey ?? '',
        firebaseAppId: data.push.firebaseAppId ?? '',
        firebaseMessagingSenderId: data.push.firebaseMessagingSenderId ?? '',
      }));
    }
  }, [data]);

  const save = useMutation({
    mutationFn: () => apiFetch('/integrations/push', { method: 'PUT', body: JSON.stringify(form) }),
    onSuccess: () => {
      showToast('Push settings saved');
      qc.invalidateQueries({ queryKey: ['integrations'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Save failed'),
  });

  const test = useMutation({
    mutationFn: () =>
      apiFetch<{ message?: string }>('/integrations/push/test', {
        method: 'POST',
        body: JSON.stringify(
          testToken.trim()
            ? { deviceToken: testToken.trim(), platform: testPlatform }
            : {},
        ),
      }),
    onSuccess: (res) => showToast(res.message ?? 'Test sent'),
    onError: (e) => showToast(e instanceof Error ? e.message : 'Test failed'),
  });

  return (
    <BackendPortal activePage="push" title="Push notifications">
      <PageHeader title={t('push.title', 'Push notifications')} subtitle={t('push.subtitle', 'FCM HTTP v1 for mobile · Web Push VAPID keys')} />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        <div style={{ maxWidth: 720, display: 'grid', gap: 18 }}>
        <Card>
          <div style={{ padding: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
              <h3 style={{ margin: 0 }}>{t('push.firebaseWebPush', 'Firebase / Web Push')}</h3>
              <Badge variant={data?.push.configured ? 'success' : 'orange'}>
                {data?.push.configured ? t('common.pushConfigured', 'Push configured') : t('common.demoMode', 'Demo mode')}
              </Badge>
            </div>
            <div className="auth-field">
              <label>Provider</label>
              <select className="input" value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value as 'demo' | 'fcm' })}>
                <option value="demo">Demo (log only)</option>
                <option value="fcm">Firebase Cloud Messaging</option>
              </select>
            </div>
            {form.provider === 'fcm' && (
              <>
                <div className="auth-field">
                  <label>FCM service account JSON (HTTP v1 — recommended)</label>
                  <textarea
                    className="input"
                    rows={4}
                    placeholder='Paste Firebase service account JSON…'
                    value={form.serviceAccountJson}
                    onChange={(e) => setForm({ ...form, serviceAccountJson: e.target.value })}
                  />
                  {data?.push.serviceAccountConfigured && !form.serviceAccountJson && (
                    <span className="muted" style={{ fontSize: 12 }}>Service account on file — leave blank to keep</span>
                  )}
                </div>
                <div className="auth-field"><label>Legacy FCM server key (optional)</label><input className="input" type="password" value={form.serverKey} onChange={(e) => setForm({ ...form, serverKey: e.target.value })} placeholder="Leave blank to keep existing" /></div>
                <div className="auth-field"><label>Firebase Web API key</label><input className="input" value={form.firebaseApiKey} onChange={(e) => setForm({ ...form, firebaseApiKey: e.target.value })} placeholder="For native SDK config via /push/config" /></div>
                <div className="auth-field"><label>Firebase App ID</label><input className="input" value={form.firebaseAppId} onChange={(e) => setForm({ ...form, firebaseAppId: e.target.value })} /></div>
                <div className="auth-field"><label>Messaging sender ID</label><input className="input" value={form.firebaseMessagingSenderId} onChange={(e) => setForm({ ...form, firebaseMessagingSenderId: e.target.value })} /></div>
              </>
            )}
            <div className="auth-field"><label>VAPID public key</label><input className="input" value={form.vapidPublicKey} onChange={(e) => setForm({ ...form, vapidPublicKey: e.target.value })} /></div>
            <div className="auth-field"><label>VAPID private key</label><input className="input" type="password" value={form.vapidPrivateKey} onChange={(e) => setForm({ ...form, vapidPrivateKey: e.target.value })} placeholder="Leave blank to keep existing" /></div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>Save</button>
              <button type="button" className="btn btn-ghost" disabled={test.isPending} onClick={() => test.mutate()}>Send test (current user)</button>
            </div>
          </div>
        </Card>

        <Card>
          <div style={{ padding: 24 }}>
            <h3 style={{ marginTop: 0 }}>Native Android / iOS</h3>
            <p className="muted" style={{ fontSize: 13, lineHeight: 1.5 }}>
              Wrap the patient PWA or doctor portal in Capacitor with <code>@capacitor/push-notifications</code>.
              Tokens register automatically on login. Custom shells can call{' '}
              <code>window.__CC_onNativePushToken(token, &apos;android&apos;|&apos;ios&apos;)</code>.
              Configure FCM service account above for HTTP v1 delivery.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 10, marginTop: 12 }}>
              <input className="input" placeholder="Test device FCM token" value={testToken} onChange={(e) => setTestToken(e.target.value)} />
              <select className="input" value={testPlatform} onChange={(e) => setTestPlatform(e.target.value as 'android' | 'ios')}>
                <option value="android">Android</option>
                <option value="ios">iOS</option>
              </select>
            </div>
            <button type="button" className="btn btn-soft btn-sm" style={{ marginTop: 10 }} disabled={!testToken.trim() || test.isPending} onClick={() => test.mutate()}>
              Send to device token
            </button>
          </div>
        </Card>
        </div>
      </PageState>
    </BackendPortal>
  );
}
