import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../../lib/api';

const GATEWAYS = {
  bkash: { name: 'bKash', color: '#E2136E' },
  nagad: { name: 'Nagad', color: '#F6921E' },
  rocket: { name: 'Rocket', color: '#8B2E8B' },
} as const;

type GatewayKey = keyof typeof GATEWAYS;

export default function DemoBillingPage() {
  const { gateway = 'bkash-demo' } = useParams<{ gateway: string }>();
  const [params] = useSearchParams();
  const tranId = params.get('tran_id') ?? '';
  const gatewayKey = gateway.replace(/-demo$/, '') as GatewayKey;
  const meta = GATEWAYS[gatewayKey] ?? GATEWAYS.bkash;
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [error, setError] = useState('');

  const complete = async () => {
    if (!tranId) {
      setError('Missing transaction ID');
      setStatus('error');
      return;
    }
    setStatus('loading');
    try {
      await apiFetch('/billing/demo-complete', { method: 'POST', body: JSON.stringify({ tranId }) });
      setStatus('done');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Payment could not be completed');
      setStatus('error');
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: 'var(--color-bg-soft)' }}>
      <div className="card" style={{ maxWidth: 420, width: '100%', padding: 32, textAlign: 'center' }}>
        <div style={{ width: 56, height: 56, borderRadius: 14, background: meta.color, color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 22, margin: '0 auto 16px' }}>
          {meta.name[0]}
        </div>
        <h1 style={{ margin: '0 0 8px', fontSize: 22 }}>{meta.name} demo checkout</h1>
        <p className="muted" style={{ fontSize: 14, marginBottom: 20 }}>
          Sandbox payment simulation for doctor subscriptions. No real money is charged.
        </p>
        {tranId && (
          <code style={{ display: 'block', padding: 12, background: 'var(--color-bg-soft)', borderRadius: 8, fontSize: 12, marginBottom: 20, wordBreak: 'break-all' }}>
            {tranId}
          </code>
        )}
        {status === 'done' ? (
          <>
            <p style={{ color: 'var(--color-success)', fontWeight: 600 }}>Payment recorded successfully.</p>
            <Link to="/app/billing" className="btn btn-primary" style={{ marginTop: 16, display: 'inline-block' }}>
              Back to subscription
            </Link>
          </>
        ) : (
          <>
            {status === 'error' && <p style={{ color: 'var(--color-danger)', fontSize: 13 }}>{error}</p>}
            <button type="button" className="btn btn-primary" disabled={status === 'loading' || !tranId} onClick={() => void complete()}>
              {status === 'loading' ? 'Processing…' : `Confirm demo ${meta.name} payment`}
            </button>
            <p className="muted" style={{ fontSize: 12, marginTop: 16 }}>
              Log in as a doctor first if this button fails with “Payment not found”.
            </p>
            <Link to="/app/billing" className="btn btn-ghost btn-sm" style={{ marginTop: 12, display: 'inline-block' }}>
              Cancel
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
