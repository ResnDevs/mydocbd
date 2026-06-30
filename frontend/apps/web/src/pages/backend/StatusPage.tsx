import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Card, PageHeader } from '@connected-care/ui';
import { BackendPortal } from '../../layouts/BackendPortal';
import { usePortalT } from '../../context/PortalI18nContext';
import { apiFetch, getApiToken } from '../../lib/api';

type Health = {
  ok: boolean;
  db: string;
  redis: string;
  uptimeSec?: number;
  counts?: { patients: number; users: number; prescriptions: number; drugs?: number };
  catalog?: { connected: boolean; globalCount: number };
  integrations?: Record<string, boolean> | null;
  security?: {
    production: boolean;
    jwtStrong: boolean;
    demoOtpDisabled: boolean;
    corsConfigured: boolean;
    publicUrlHttps: boolean;
    ipAllowlistConfigured: boolean;
    platformOrgConfigured: boolean;
    productionReady: boolean;
  };
};

type DeployCheck = {
  id: string;
  label: string;
  ok: boolean | null;
  optional?: boolean;
  href?: string;
  note?: string;
};

export default function BackendStatusPage() {
  const t = usePortalT();
  const [health, setHealth] = useState<Health | null>(null);
  const [me, setMe] = useState<object | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    fetch('/health')
      .then((r) => r.json())
      .then(setHealth)
      .catch(() => setErr('API not running — start npm run dev:api'));

    if (getApiToken()) {
      apiFetch<object>('/auth/me')
        .then(setMe)
        .catch((e) => setMe({ error: e.message }));
    }
  }, []);

  const deployChecks = useMemo((): DeployCheck[] => {
    if (!health) return [];
    const integ = health.integrations ?? {};
    const httpsOk =
      typeof window !== 'undefined' &&
      (window.location.protocol === 'https:' || window.location.hostname === 'localhost');
    const sec = health.security;
    return [
      { id: 'db', label: 'PostgreSQL connected', ok: health.db === 'up' },
      {
        id: 'medicine-catalog',
        label: 'Medicine database connected',
        ok: (health.catalog?.connected ?? (health.counts?.drugs ?? 0) > 0) || false,
        href: '/backend/drugs',
        note:
          health.catalog && !health.catalog.connected
            ? 'Global catalog empty — API will auto-seed core medicines on restart, or POST /setup/seed-drugs'
            : undefined,
      },
      { id: 'redis', label: 'Redis cache', ok: health.redis === 'up', optional: health.redis !== 'up' },
      { id: 'sms', label: 'SMS gateway configured', ok: integ.sms ?? false, href: '/backend/sms' },
      { id: 'email', label: 'Email gateway configured', ok: integ.email ?? false, href: '/backend/email' },
      { id: 'storage', label: 'File storage (S3/R2)', ok: integ.storage ?? false, href: '/backend/storage' },
      { id: 'payment', label: 'Payment gateway', ok: integ.payment ?? false, href: '/backend/gateway' },
      { id: 'bkash', label: 'bKash checkout', ok: integ.bkash ?? false, href: '/backend/gateway' },
      { id: 'nagad', label: 'Nagad checkout', ok: integ.nagad ?? false, href: '/backend/gateway' },
      { id: 'rocket', label: 'Rocket checkout', ok: integ.rocket ?? false, href: '/backend/gateway' },
      { id: 'push', label: 'Web push (VAPID)', ok: integ.push ?? false, href: '/backend/push' },
      {
        id: 'jitsi-jwt',
        label: 'Jitsi JWT (self-hosted video)',
        ok: integ.jitsiJwt ?? false,
        optional: true,
        note: integ.jitsiJwt ? undefined : 'Set JITSI_APP_ID + JITSI_APP_SECRET for private Jitsi rooms',
      },
      { id: 'https', label: 'HTTPS in production', ok: httpsOk },
      {
        id: 'jwt',
        label: 'Strong JWT_SECRET set',
        ok: sec ? sec.jwtStrong : null,
        note: sec && !sec.jwtStrong ? 'Use 32+ random chars — see backend/.env.example' : undefined,
      },
      {
        id: 'demo-otp',
        label: 'DEMO_OTP disabled',
        ok: sec ? sec.demoOtpDisabled : null,
        note: sec && !sec.demoOtpDisabled ? 'Remove DEMO_OTP or set DEMO_OTP=false before go-live' : undefined,
      },
      {
        id: 'cors',
        label: 'CORS_ORIGIN configured',
        ok: sec ? sec.corsConfigured : null,
        note: 'Must match your deployed web app URL',
      },
      {
        id: 'ip-allowlist',
        label: 'BACKEND_IP_ALLOWLIST set',
        ok: sec ? sec.ipAllowlistConfigured : null,
        optional: !sec?.production,
        note: sec && !sec.ipAllowlistConfigured ? 'Restrict /platform and /integrations to trusted IPs in production' : undefined,
      },
      {
        id: 'platform-org',
        label: 'PLATFORM_ORG_SLUG set',
        ok: sec ? sec.platformOrgConfigured : null,
        note: sec && !sec.platformOrgConfigured ? 'Required for platform admin routes' : undefined,
      },
      {
        id: 'prod-ready',
        label: 'Production security checklist',
        ok: sec ? sec.productionReady : null,
      },
    ];
  }, [health]);

  const readyCount = deployChecks.filter((c) => c.ok === true).length;
  const actionCount = deployChecks.filter((c) => c.ok === false && !c.optional).length;

  return (
    <BackendPortal activePage="status" title="API status">
      <PageHeader
        title={t('status.title', 'System status')}
        subtitle={t('status.subtitle', 'Database, Redis, and platform health')}
      />
      {health && (
        <div className="grid-4" style={{ marginBottom: 20 }}>
          <Card><div style={{ padding: 20 }}><div className="muted" style={{ fontSize: 12 }}>API</div><Badge variant={health.ok ? 'success' : 'orange'}>{health.ok ? 'Healthy' : 'Degraded'}</Badge></div></Card>
          <Card><div style={{ padding: 20 }}><div className="muted" style={{ fontSize: 12 }}>PostgreSQL</div><Badge variant={health.db === 'up' ? 'success' : 'orange'}>{health.db}</Badge></div></Card>
          <Card><div style={{ padding: 20 }}><div className="muted" style={{ fontSize: 12 }}>Redis</div><Badge variant={health.redis === 'up' ? 'success' : 'yellow'}>{health.redis}</Badge></div></Card>
          <Card><div style={{ padding: 20 }}><div className="muted" style={{ fontSize: 12 }}>Uptime</div><div style={{ fontWeight: 700 }}>{health.uptimeSec != null ? `${Math.floor(health.uptimeSec / 60)}m` : '—'}</div></div></Card>
        </div>
      )}
      {deployChecks.length > 0 && (
        <div style={{ marginBottom: 20 }}>
          <Card>
            <div className="card-h">
              <h3>{t('status.deployTitle', 'Production deployment checklist')}</h3>
              <Badge variant={actionCount === 0 ? 'success' : 'orange'}>
                {readyCount}/{deployChecks.length} ready
              </Badge>
            </div>
            <ul style={{ margin: 0, padding: '8px 20px 20px', listStyle: 'none' }}>
              {deployChecks.map((check) => (
                <li
                  key={check.id}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 12,
                    padding: '10px 0',
                    borderBottom: '1px solid var(--color-border)',
                  }}
                >
                  <Badge
                    variant={
                      check.ok === true ? 'success' : check.ok === false ? (check.optional ? 'yellow' : 'orange') : 'blue'
                    }
                  >
                    {check.ok === true ? '✓' : check.ok === false ? (check.optional ? '~' : '!') : '·'}
                  </Badge>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600 }}>{check.label}</div>
                    {check.note && <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{check.note}</div>}
                  </div>
                  {check.href && check.ok === false && (
                    <Link to={check.href} className="btn btn-ghost btn-sm">
                      {t('common.configure', 'Configure')}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
      {health?.integrations && (
        <div style={{ marginBottom: 20 }}>
          <Card>
            <div className="card-h"><h3>Integrations</h3></div>
            <div style={{ padding: '0 20px 20px', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {Object.entries(health.integrations).map(([key, on]) => (
                <Badge key={key} variant={on ? 'success' : 'orange'}>
                  {key}: {on ? 'on' : 'off'}
                </Badge>
              ))}
            </div>
          </Card>
        </div>
      )}
      <div className="grid-2">
        <Card>
          <div className="card-h"><h3>Health payload</h3></div>
          <pre style={{ margin: 0, padding: 20, fontSize: 12, overflow: 'auto' }}>
            {health ? JSON.stringify(health, null, 2) : err ?? t('common.loading', 'Checking…')}
          </pre>
        </Card>
        <Card>
          <div className="card-h"><h3>Session (GET /auth/me)</h3></div>
          <pre style={{ margin: 0, padding: 20, fontSize: 12, overflow: 'auto' }}>
            {getApiToken() ? (me ? JSON.stringify(me, null, 2) : t('common.loading', 'Loading…')) : 'No token — log in first'}
          </pre>
          {!getApiToken() && (
            <div style={{ padding: '0 20px 20px' }}>
              <Link to="/login?role=admin" className="btn btn-primary btn-sm">Log in</Link>
            </div>
          )}
        </Card>
      </div>
    </BackendPortal>
  );
}
