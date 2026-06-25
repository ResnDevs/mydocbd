import { useEffect, useState } from 'react';
import { Card, PageHeader, useToast } from '@connected-care/ui';
import { BackendPortal } from '../../layouts/BackendPortal';
import { apiFetch } from '../../lib/api';
import { CmsThemePreviewPane } from '../../components/CmsPreviewPane';

const TOKEN_FIELDS: { key: string; label: string; type?: string }[] = [
  { key: 'colorPrimary', label: 'Primary brand' },
  { key: 'colorPrimaryDark', label: 'Primary dark (sidebar)' },
  { key: 'colorHeading', label: 'Headings' },
  { key: 'colorText', label: 'Body text' },
  { key: 'colorMuted', label: 'Muted text' },
  { key: 'colorBlue', label: 'Doctor accent' },
  { key: 'colorMint', label: 'Assistant accent' },
  { key: 'colorPink', label: 'Patient accent' },
  { key: 'colorYellow', label: 'Admin accent' },
  { key: 'colorOrange', label: 'Alerts' },
  { key: 'colorSuccess', label: 'Success' },
  { key: 'colorDanger', label: 'Danger' },
  { key: 'fontFamily', label: 'Font (EN)' },
  { key: 'fontFamilyBn', label: 'Font (BN)' },
];

export default function CmsThemePage() {
  const { showToast } = useToast();
  const [tokens, setTokens] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<Record<string, string>>('/admin/theme')
      .then(setTokens)
      .catch(() =>
        apiFetch<Record<string, string>>('/theme').then(setTokens).catch(() => showToast('Could not load theme')),
      )
      .finally(() => setLoading(false));
  }, [showToast]);

  const save = async () => {
    try {
      await apiFetch('/admin/theme', {
        method: 'PUT',
        body: JSON.stringify({ tokens }),
      });
      showToast('Theme saved for this clinic');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Save failed — log in as admin');
    }
  };

  return (
    <BackendPortal activePage="cms-theme" title="Theme" breadcrumb="CMS > Theme">
      <PageHeader title="Theme &amp; colors" subtitle="Per-clinic overrides — aligned with design tokens.css" />

      <div className="grid-2">
        <Card>
          <div className="card-h">
            <h3>Design tokens</h3>
            <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={loading}>
              Save theme
            </button>
          </div>
          <div style={{ padding: 20 }}>
            {loading ? (
              <p className="text-muted">Loading…</p>
            ) : (
              TOKEN_FIELDS.map(({ key, label, type = 'text' }) => (
                <div className="auth-field" key={key}>
                  <label>{label}</label>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    {type === 'text' && key.startsWith('color') && (
                      <input
                        type="color"
                        value={tokens[key] ?? '#000000'}
                        onChange={(e) => setTokens((t) => ({ ...t, [key]: e.target.value }))}
                        style={{ width: 44, height: 36, padding: 0, border: 'none' }}
                      />
                    )}
                    <input
                      className="input"
                      type={type}
                      value={tokens[key] ?? ''}
                      onChange={(e) => setTokens((t) => ({ ...t, [key]: e.target.value }))}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card>
          <div className="card-h">
            <h3>Live preview</h3>
          </div>
          <div style={{ padding: 20 }}>
            <CmsThemePreviewPane tokens={tokens} />
          </div>
        </Card>
      </div>
    </BackendPortal>
  );
}
