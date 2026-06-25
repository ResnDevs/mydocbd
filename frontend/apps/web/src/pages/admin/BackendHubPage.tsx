import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Database, FileText, Palette, Server } from 'lucide-react';
import { Card, PageHeader } from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { getApiToken } from '../../lib/api';

export default function BackendHubPage() {
  const [health, setHealth] = useState<'loading' | 'ok' | 'error'>('loading');
  const [apiInfo, setApiInfo] = useState<Record<string, unknown> | null>(null);
  const hasToken = !!getApiToken();

  useEffect(() => {
    fetch('/health')
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => {
        setHealth('ok');
        setApiInfo(data);
      })
      .catch(() => setHealth('error'));
  }, []);

  return (
    <AdminPortal activePage="backend" title="Backend" primaryAction={{ label: 'Content editor', href: '/admin/cms/content' }}>
      <PageHeader
        title="Backend console"
        subtitle="Manage CMS copy, theme, and settings — all changes apply without redeploying the frontend"
      />

      <div className={`banner ${health === 'ok' ? 'banner-ok' : health === 'error' ? 'banner-warn' : ''}`} style={{ marginBottom: 20 }}>
        <Server size={18} />
        <span>
          API status:{' '}
          {health === 'loading' && 'Checking…'}
          {health === 'ok' && 'Connected (localhost:3000)'}
          {health === 'error' && 'API not reachable — run npm run dev:api'}
        </span>
        {!hasToken && (
          <Link to="/login?role=admin" className="btn btn-soft btn-sm" style={{ marginLeft: 'auto' }}>
            Log in as admin
          </Link>
        )}
      </div>

      <div className="grid-3" style={{ marginBottom: 24 }}>
        <Link to="/admin/cms/content" className="portal-card" style={{ textDecoration: 'none', color: 'inherit' }}>
          <div className="portal-card-icon" style={{ background: 'var(--tint-blue)', color: '#2563A8' }}>
            <FileText size={24} />
          </div>
          <h3>Content (CMS)</h3>
          <p className="portal-card-desc">Edit every label, patient i18n string (EN / বাং), FAQ, and portal copy.</p>
          <span className="portal-card-go">
            Open editor <ArrowRight size={16} />
          </span>
        </Link>

        <Link to="/admin/cms/theme" className="portal-card" style={{ textDecoration: 'none', color: 'inherit' }}>
          <div className="portal-card-icon" style={{ background: 'var(--tint-pink)', color: '#8a3556' }}>
            <Palette size={24} />
          </div>
          <h3>Theme &amp; colors</h3>
          <p className="portal-card-desc">Brand navy, role accents, fonts — matches tokens.css, editable per clinic.</p>
          <span className="portal-card-go">
            Open theme <ArrowRight size={16} />
          </span>
        </Link>

        <Link to="/admin/cms/settings" className="portal-card" style={{ textDecoration: 'none', color: 'inherit' }}>
          <div className="portal-card-icon" style={{ background: 'var(--tint-yellow)', color: '#8A7515' }}>
            <Database size={24} />
          </div>
          <h3>Platform settings</h3>
          <p className="portal-card-desc">Org name, queue rules, compliance toggles, feature flags.</p>
          <span className="portal-card-go">
            Open settings <ArrowRight size={16} />
          </span>
        </Link>
      </div>

      <Card>
        <div className="card-h">
          <h3>API overview</h3>
        </div>
        <div style={{ padding: 20 }}>
          {apiInfo ? (
            <pre style={{ margin: 0, fontSize: 12, overflow: 'auto', background: 'var(--color-bg-soft)', padding: 16, borderRadius: 8 }}>
              {JSON.stringify(apiInfo, null, 2)}
            </pre>
          ) : (
            <p className="text-muted">Start the API with <code>npm run dev:api</code></p>
          )}
        </div>
      </Card>
    </AdminPortal>
  );
}
