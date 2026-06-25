import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { Card, PageHeader, useToast } from '@connected-care/ui';
import { BackendPortal } from '../../layouts/BackendPortal';
import { CmsPreviewPane } from '../../components/CmsPreviewPane';
import { usePortalT } from '../../context/PortalI18nContext';

const NAMESPACES = [
  'patient',
  'nav.doctor',
  'nav.assistant',
  'nav.patient',
  'nav.admin',
  'portal.doctor',
  'portal.assistant',
  'portal.patient',
  'portal.admin',
  'public.landing',
  'public.login',
  'doctor.faq',
  'patient.chrome',
];

export default function CmsContentPage() {
  const t = usePortalT();
  const { showToast } = useToast();
  const [locale, setLocale] = useState<'en' | 'bn'>('en');
  const [namespace, setNamespace] = useState('patient');
  const [entries, setEntries] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [historyKey, setHistoryKey] = useState<string | null>(null);
  const [history, setHistory] = useState<Array<{ version: number; value: string; savedAt: string }>>([]);
  const [previewKey, setPreviewKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<{ entries: Record<string, string> }>(
        `/admin/content?locale=${locale}&namespace=${encodeURIComponent(namespace)}`,
      );
      setEntries(data.entries);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to load content');
      try {
        const pub = await apiFetch<{ entries: Record<string, string> }>(
          `/content?locale=${locale}&namespace=${encodeURIComponent(namespace)}`,
        );
        setEntries(pub.entries);
        showToast('Showing read-only platform content — log in as admin to edit');
      } catch {
        setEntries({});
      }
    } finally {
      setLoading(false);
    }
  }, [locale, namespace, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return Object.entries(entries)
      .filter(([k, v]) => !q || k.toLowerCase().includes(q) || v.toLowerCase().includes(q))
      .sort(([a], [b]) => a.localeCompare(b));
  }, [entries, filter]);

  const loadHistory = async (key: string) => {
    try {
      const data = await apiFetch<{ revisions: Array<{ version: number; value: string; savedAt: string }> }>(
        `/admin/content/${encodeURIComponent(key)}/history?locale=${locale}`,
      );
      setHistory(data.revisions);
      setHistoryKey(key);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'No history yet');
    }
  };

  const revert = async (key: string, version: number) => {
    try {
      await apiFetch(`/admin/content/${encodeURIComponent(key)}/revert`, {
        method: 'POST',
        body: JSON.stringify({ locale, version }),
      });
      await load();
      setHistoryKey(null);
      showToast(`Reverted to version ${version}`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Revert failed');
    }
  };

  const save = async (key: string, value: string) => {
    try {
      await apiFetch(`/admin/content/${encodeURIComponent(key)}`, {
        method: 'PUT',
        body: JSON.stringify({ locale, value }),
      });
      setEntries((prev) => ({ ...prev, [key]: value }));
      setEditingKey(null);
      showToast('Saved — live on next frontend fetch');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Save failed');
    }
  };

  const previewValue = previewKey
    ? editingKey === previewKey
      ? editValue
      : (entries[previewKey] ?? '')
    : '';

  return (
    <BackendPortal activePage="cms-content" title="Content editor" breadcrumb="CMS > Content">
      <PageHeader
        title={t('cms.title', 'Content editor')}
        subtitle={t('cms.subtitle', 'Change any user-facing text — patient mobile, nav labels, FAQ, login copy')}
      />

      <div className="toolbar" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
        <select className="input" value={namespace} onChange={(e) => setNamespace(e.target.value)} style={{ maxWidth: 220 }}>
          {NAMESPACES.map((ns) => (
            <option key={ns} value={ns}>
              {ns}
            </option>
          ))}
        </select>
        <div className="lang-toggle dark">
          <button type="button" className={locale === 'en' ? 'on' : ''} onClick={() => setLocale('en')}>
            EN
          </button>
          <button type="button" className={locale === 'bn' ? 'on' : ''} onClick={() => setLocale('bn')}>
            বাং
          </button>
        </div>
        <input
          className="input"
          placeholder={t('cms.searchKeys', 'Search keys or text…')}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          style={{ flex: 1, minWidth: 200 }}
        />
        <button type="button" className="btn btn-ghost btn-sm" onClick={load}>
          {t('cms.refresh', 'Refresh')}
        </button>
      </div>

      <div className={previewKey ? 'cms-editor-grid' : undefined}>
      <Card>
        <div className="card-h">
          <h3>
            {namespace} · {locale.toUpperCase()} ({filtered.length} keys)
          </h3>
          {previewKey && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPreviewKey(null)}>
              {t('cms.closePreview', 'Close preview')}
            </button>
          )}
        </div>
        {loading ? (
          <div style={{ padding: 24, color: 'var(--color-muted)' }}>{t('common.loading', 'Loading…')}</div>
        ) : filtered.length === 0 ? (
          <div style={{ padding: 24, color: 'var(--color-muted)' }}>{t('cms.noKeys', 'No keys in this namespace.')}</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: '38%' }}>{t('cms.keys', 'Key')}</th>
                  <th>{t('cms.value', 'Value')}</th>
                  <th style={{ width: 90 }} />
                </tr>
              </thead>
              <tbody>
                {filtered.map(([key, value]) => (
                  <tr key={key}>
                    <td>
                      <code style={{ fontSize: 11 }}>{key}</code>
                    </td>
                    <td>
                      {editingKey === key ? (
                        <textarea
                          className="input"
                          rows={2}
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          style={{ width: '100%' }}
                        />
                      ) : (
                        <span className={locale === 'bn' ? 'bn' : ''}>{value}</span>
                      )}
                    </td>
                    <td>
                      {editingKey === key ? (
                        <>
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => save(key, editValue)}>
                            {t('common.save', 'Save')}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => setEditingKey(null)}
                            style={{ marginLeft: 4 }}
                          >
                            {t('common.cancel', 'Cancel')}
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="btn btn-soft btn-sm"
                            onClick={() => {
                              setEditingKey(key);
                              setEditValue(value);
                            }}
                          >
                            {t('common.edit', 'Edit')}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ marginLeft: 4 }}
                            onClick={() => setPreviewKey(key)}
                          >
                            {t('cms.preview', 'Preview')}
                          </button>
                          <button type="button" className="btn btn-ghost btn-sm" style={{ marginLeft: 4 }} onClick={() => void loadHistory(key)}>
                            {t('cms.history', 'History')}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {previewKey && (
        <Card>
          <div className="card-h">
            <h3>{t('cms.previewDraft', 'Preview')} {editingKey === previewKey ? '(draft)' : ''}</h3>
          </div>
          <div style={{ padding: 20 }}>
            <CmsPreviewPane namespace={namespace} locale={locale} keyName={previewKey} value={previewValue} />
          </div>
        </Card>
      )}
      </div>

      {historyKey && (
        <div className="modal-overlay" role="presentation" onClick={() => setHistoryKey(null)}>
          <div className="modal" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
            <h3>{t('cms.versionHistory', 'Version history')} — {historyKey}</h3>
            {history.length === 0 ? (
              <p className="muted">{t('cms.noPreviousVersions', 'No previous versions saved yet. Edits will create history from now on.')}</p>
            ) : (
              <div style={{ maxHeight: 320, overflow: 'auto' }}>
                {history.map((rev) => (
                  <div key={rev.version} style={{ padding: '10px 0', borderBottom: '1px solid var(--color-border)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                      <strong>v{rev.version}</strong>
                      <span className="muted" style={{ fontSize: 12 }}>{new Date(rev.savedAt).toLocaleString()}</span>
                    </div>
                    <div style={{ fontSize: 13, marginBottom: 8 }} className={locale === 'bn' ? 'bn' : ''}>{rev.value}</div>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => void revert(historyKey, rev.version)}>{t('cms.revert', 'Revert')}</button>
                  </div>
                ))}
              </div>
            )}
            <button type="button" className="btn btn-ghost" style={{ marginTop: 12 }} onClick={() => setHistoryKey(null)}>{t('cms.close', 'Close')}</button>
          </div>
        </div>
      )}
    </BackendPortal>
  );
}
