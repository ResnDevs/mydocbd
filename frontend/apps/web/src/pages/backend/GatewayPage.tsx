import { useEffect, useState } from 'react';
import { Badge, Card, PageHeader } from '@connected-care/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BackendPortal } from '../../layouts/BackendPortal';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';

type IntegrationPayment = {
  provider: string;
  storeId?: string;
  storeIdMasked?: string;
  storePasswordMasked?: string;
  sandbox: boolean;
  configured: boolean;
};

export default function GatewayPage() {
  const qc = useQueryClient();
  const [storeId, setStoreId] = useState('');
  const [storePassword, setStorePassword] = useState('');
  const [sandbox, setSandbox] = useState(true);
  const [saved, setSaved] = useState<string | null>(null);

  const [bkash, setBkash] = useState({ enabled: false, appKey: '', appSecret: '', sandbox: true });
  const [nagad, setNagad] = useState({ enabled: false, appKey: '', appSecret: '', sandbox: true });
  const [rocket, setRocket] = useState({ enabled: false, appKey: '', appSecret: '', sandbox: true });
  const [portwallet, setPortwallet] = useState({ enabled: false, appKey: '', appSecret: '', sandbox: true, apiBaseUrl: '' });
  const [sslecommerce, setSslecommerce] = useState({ enabled: false, appKey: '', appSecret: '', sandbox: true, apiBaseUrl: '' });

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['integrations'],
    queryFn: () =>
      apiFetch<{
        payment: IntegrationPayment;
        bkash: { enabled: boolean; sandbox: boolean; configured: boolean };
        nagad: { enabled: boolean; sandbox: boolean; configured: boolean };
        rocket: { enabled: boolean; sandbox: boolean; configured: boolean };
        portwallet?: { enabled: boolean; sandbox: boolean; configured: boolean };
        sslecommerce?: { enabled: boolean; sandbox: boolean; configured: boolean };
      }>('/integrations'),
  });

  useEffect(() => {
    if (data) {
      setBkash((b) => ({ ...b, enabled: data.bkash?.enabled ?? false, sandbox: data.bkash?.sandbox ?? true }));
      setNagad((n) => ({ ...n, enabled: data.nagad?.enabled ?? false, sandbox: data.nagad?.sandbox ?? true }));
      setRocket((r) => ({ ...r, enabled: data.rocket?.enabled ?? false, sandbox: data.rocket?.sandbox ?? true }));
      setPortwallet((p) => ({ ...p, enabled: data.portwallet?.enabled ?? false, sandbox: data.portwallet?.sandbox ?? true }));
      setSslecommerce((s) => ({ ...s, enabled: data.sslecommerce?.enabled ?? false, sandbox: data.sslecommerce?.sandbox ?? true }));
    }
  }, [data]);

  const save = useMutation({
    mutationFn: () =>
      apiFetch('/integrations/payment', {
        method: 'PUT',
        body: JSON.stringify({ storeId, storePassword, sandbox }),
      }),
    onSuccess: () => {
      setSaved('SSL Commerz credentials saved');
      setStorePassword('');
      qc.invalidateQueries({ queryKey: ['integrations'] });
    },
  });

  const saveBkash = useMutation({
    mutationFn: () => apiFetch('/integrations/bkash', { method: 'PUT', body: JSON.stringify(bkash) }),
    onSuccess: () => {
      setSaved('bKash settings saved');
      qc.invalidateQueries({ queryKey: ['integrations'] });
    },
  });

  const saveNagad = useMutation({
    mutationFn: () => apiFetch('/integrations/nagad', { method: 'PUT', body: JSON.stringify(nagad) }),
    onSuccess: () => {
      setSaved('Nagad settings saved');
      qc.invalidateQueries({ queryKey: ['integrations'] });
    },
  });

  const saveRocket = useMutation({
    mutationFn: () => apiFetch('/integrations/rocket', { method: 'PUT', body: JSON.stringify(rocket) }),
    onSuccess: () => {
      setSaved('Rocket settings saved');
      qc.invalidateQueries({ queryKey: ['integrations'] });
    },
  });

  const savePortwallet = useMutation({
    mutationFn: () => apiFetch('/integrations/portwallet', { method: 'PUT', body: JSON.stringify(portwallet) }),
    onSuccess: () => {
      setSaved('PortWallet settings saved');
      qc.invalidateQueries({ queryKey: ['integrations'] });
    },
  });

  const saveSslecommerce = useMutation({
    mutationFn: () => apiFetch('/integrations/sslecommerce', { method: 'PUT', body: JSON.stringify(sslecommerce) }),
    onSuccess: () => {
      setSaved('SSL Ecommerce settings saved');
      qc.invalidateQueries({ queryKey: ['integrations'] });
    },
  });

  return (
    <BackendPortal activePage="gateway" title="Payment Gateway">
      <PageHeader
        title="Payment gateway"
        subtitle="Connect SSL Commerz — doctors and clinics pay subscriptions here. Patients are never billed."
      />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        {data && (
          <div style={{ display: 'grid', gap: 20, maxWidth: 640 }}>
            <Card>
              <div style={{ padding: 24, display: 'grid', gap: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 style={{ margin: 0 }}>{data.payment.provider}</h3>
                  <Badge variant={data.payment.configured ? 'success' : 'orange'}>
                    {data.payment.configured ? 'Connected' : 'Not connected'}
                  </Badge>
                </div>
                {data.payment.configured && (
                  <div className="grid-2">
                    <div>
                      <span className="muted">Store ID</span>
                      <div>
                        <b>{data.payment.storeIdMasked ?? '—'}</b>
                      </div>
                    </div>
                    <div>
                      <span className="muted">Mode</span>
                      <div>
                        <b>{data.payment.sandbox ? 'Sandbox' : 'Live'}</b>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </Card>

            <Card>
              <form
                style={{ padding: 24, display: 'grid', gap: 14 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  setSaved(null);
                  if (!storeId.trim() || !storePassword.trim()) {
                    setSaved('Store ID and store password are required');
                    return;
                  }
                  save.mutate();
                }}
              >
                <h3 style={{ margin: 0 }}>Connect SSL Commerz</h3>
                {saved && !saved.toLowerCase().includes('saved') && (
                  <p style={{ color: 'var(--color-danger)', margin: 0, fontSize: 13 }}>{saved}</p>
                )}
                <label>
                  <span className="muted" style={{ fontSize: 12 }}>Store ID</span>
                  <input
                    className="input"
                    value={storeId}
                    onChange={(e) => setStoreId(e.target.value)}
                    placeholder={data.payment.storeIdMasked ?? 'your_store_id'}
                    required
                  />
                </label>
                <label>
                  <span className="muted" style={{ fontSize: 12 }}>Store password</span>
                  <input
                    className="input"
                    type="password"
                    value={storePassword}
                    onChange={(e) => setStorePassword(e.target.value)}
                    placeholder="••••••••"
                    required
                  />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input type="checkbox" checked={sandbox} onChange={(e) => setSandbox(e.target.checked)} />
                  Sandbox mode (test payments)
                </label>
                {save.error && (
                  <p style={{ color: 'var(--color-danger)', margin: 0, fontSize: 13 }}>
                    {save.error instanceof Error ? save.error.message : 'Save failed'}
                  </p>
                )}
                {saved && <p style={{ color: '#166534', margin: 0, fontSize: 13 }}>{saved}</p>}
                <button type="submit" className="btn btn-primary" disabled={save.isPending}>
                  {save.isPending ? 'Saving…' : 'Save & connect'}
                </button>
              </form>
            </Card>

            <Card>
              <div style={{ padding: 24 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
                  <h3 style={{ margin: 0 }}>bKash Checkout</h3>
                  <Badge variant={data.bkash?.configured ? 'success' : 'orange'}>{data.bkash?.configured ? 'Configured' : 'Not configured'}</Badge>
                </div>
                <label style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                  <input type="checkbox" checked={bkash.enabled} onChange={(e) => setBkash({ ...bkash, enabled: e.target.checked })} />
                  Enable bKash as payment option
                </label>
                <div className="auth-field"><label>App key</label><input className="input" value={bkash.appKey} onChange={(e) => setBkash({ ...bkash, appKey: e.target.value })} /></div>
                <div className="auth-field"><label>App secret</label><input className="input" type="password" value={bkash.appSecret} onChange={(e) => setBkash({ ...bkash, appSecret: e.target.value })} /></div>
                <label style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                  <input type="checkbox" checked={bkash.sandbox} onChange={(e) => setBkash({ ...bkash, sandbox: e.target.checked })} />
                  Sandbox mode
                </label>
                <button type="button" className="btn btn-primary" disabled={saveBkash.isPending} onClick={() => saveBkash.mutate()}>Save bKash</button>
              </div>
            </Card>

            <Card>
              <div style={{ padding: 24 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
                  <h3 style={{ margin: 0 }}>Nagad</h3>
                  <Badge variant={data.nagad?.configured ? 'success' : 'orange'}>{data.nagad?.configured ? 'Configured' : 'Not configured'}</Badge>
                </div>
                <label style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                  <input type="checkbox" checked={nagad.enabled} onChange={(e) => setNagad({ ...nagad, enabled: e.target.checked })} />
                  Enable Nagad as payment option
                </label>
                <div className="auth-field"><label>Merchant ID</label><input className="input" value={nagad.appKey} onChange={(e) => setNagad({ ...nagad, appKey: e.target.value })} /></div>
                <div className="auth-field">
                  <label>RSA private key (PEM)</label>
                  <textarea className="input" rows={4} placeholder="-----BEGIN RSA PRIVATE KEY-----…" value={nagad.appSecret} onChange={(e) => setNagad({ ...nagad, appSecret: e.target.value })} />
                </div>
                <label style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                  <input type="checkbox" checked={nagad.sandbox} onChange={(e) => setNagad({ ...nagad, sandbox: e.target.checked })} />
                  Sandbox mode
                </label>
                <button type="button" className="btn btn-primary" disabled={saveNagad.isPending} onClick={() => saveNagad.mutate()}>Save Nagad</button>
              </div>
            </Card>

            <Card>
              <div style={{ padding: 24 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
                  <h3 style={{ margin: 0 }}>Rocket</h3>
                  <Badge variant={data.rocket?.configured ? 'success' : 'orange'}>{data.rocket?.configured ? 'Configured' : 'Not configured'}</Badge>
                </div>
                <label style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                  <input type="checkbox" checked={rocket.enabled} onChange={(e) => setRocket({ ...rocket, enabled: e.target.checked })} />
                  Enable Rocket as payment option
                </label>
                <div className="auth-field"><label>Merchant ID</label><input className="input" value={rocket.appKey} onChange={(e) => setRocket({ ...rocket, appKey: e.target.value })} /></div>
                <div className="auth-field"><label>Merchant password</label><input className="input" type="password" value={rocket.appSecret} onChange={(e) => setRocket({ ...rocket, appSecret: e.target.value })} /></div>
                <label style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                  <input type="checkbox" checked={rocket.sandbox} onChange={(e) => setRocket({ ...rocket, sandbox: e.target.checked })} />
                  Sandbox mode
                </label>
                <button type="button" className="btn btn-primary" disabled={saveRocket.isPending} onClick={() => saveRocket.mutate()}>Save Rocket</button>
              </div>
            </Card>

            <Card>
              <div style={{ padding: 24 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
                  <h3 style={{ margin: 0 }}>PortWallet</h3>
                  <Badge variant={data.portwallet?.configured ? 'success' : 'orange'}>{data.portwallet?.configured ? 'Configured' : 'Not configured'}</Badge>
                </div>
                <label style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                  <input type="checkbox" checked={portwallet.enabled} onChange={(e) => setPortwallet({ ...portwallet, enabled: e.target.checked })} />
                  Enable PortWallet as payment option
                </label>
                <div className="auth-field"><label>App key</label><input className="input" value={portwallet.appKey} onChange={(e) => setPortwallet({ ...portwallet, appKey: e.target.value })} /></div>
                <div className="auth-field"><label>App secret</label><input className="input" type="password" value={portwallet.appSecret} onChange={(e) => setPortwallet({ ...portwallet, appSecret: e.target.value })} /></div>
                <div className="auth-field"><label>API base URL (optional)</label><input className="input" placeholder="https://api.portwallet.com/payment/v2" value={portwallet.apiBaseUrl} onChange={(e) => setPortwallet({ ...portwallet, apiBaseUrl: e.target.value })} /></div>
                <label style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                  <input type="checkbox" checked={portwallet.sandbox} onChange={(e) => setPortwallet({ ...portwallet, sandbox: e.target.checked })} />
                  Sandbox mode
                </label>
                <button type="button" className="btn btn-primary" disabled={savePortwallet.isPending} onClick={() => savePortwallet.mutate()}>Save PortWallet</button>
              </div>
            </Card>

            <Card>
              <div style={{ padding: 24 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
                  <h3 style={{ margin: 0 }}>SSL Ecommerce</h3>
                  <Badge variant={data.sslecommerce?.configured ? 'success' : 'orange'}>{data.sslecommerce?.configured ? 'Configured' : 'Not configured'}</Badge>
                </div>
                <label style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                  <input type="checkbox" checked={sslecommerce.enabled} onChange={(e) => setSslecommerce({ ...sslecommerce, enabled: e.target.checked })} />
                  Enable SSL Ecommerce as payment option
                </label>
                <div className="auth-field"><label>Store ID</label><input className="input" value={sslecommerce.appKey} onChange={(e) => setSslecommerce({ ...sslecommerce, appKey: e.target.value })} /></div>
                <div className="auth-field"><label>Store password</label><input className="input" type="password" value={sslecommerce.appSecret} onChange={(e) => setSslecommerce({ ...sslecommerce, appSecret: e.target.value })} /></div>
                <div className="auth-field"><label>API base URL (optional)</label><input className="input" placeholder="https://securepay.sslcommerz.com" value={sslecommerce.apiBaseUrl} onChange={(e) => setSslecommerce({ ...sslecommerce, apiBaseUrl: e.target.value })} /></div>
                <label style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                  <input type="checkbox" checked={sslecommerce.sandbox} onChange={(e) => setSslecommerce({ ...sslecommerce, sandbox: e.target.checked })} />
                  Sandbox mode
                </label>
                <button type="button" className="btn btn-primary" disabled={saveSslecommerce.isPending} onClick={() => saveSslecommerce.mutate()}>Save SSL Ecommerce</button>
              </div>
            </Card>
          </div>
        )}
      </PageState>
    </BackendPortal>
  );
}
