import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, PageHeader } from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { OrgPortal } from '../../layouts/OrgPortal';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';

type Device = { id: string; name: string; keyPrefix: string; active: boolean; lastSeenAt: string | null; createdAt: string };
type Pacs = { configured: false } | { configured: true; baseUrl: string; username: string | null; passwordSet: boolean; updatedAt: string };

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'never');

/**
 * The clinic's own connections: analysers that post results (HL7 v2 or ASTM,
 * through an on-site bridge) and the PACS the imaging viewer reads from.
 * A device key is shown once, here, at creation; the server keeps only its hash.
 */
export default function InteropPage({ portal = 'admin' }: { portal?: 'admin' | 'org' }) {
  const qc = useQueryClient();
  const devices = useQuery({ queryKey: ['interop', 'analysers'], queryFn: () => apiFetch<{ devices: Device[] }>('/interop/analysers') });
  const pacs = useQuery({ queryKey: ['interop', 'pacs'], queryFn: () => apiFetch<Pacs>('/interop/pacs') });
  const [name, setName] = useState('');
  const [newKey, setNewKey] = useState<{ name: string; key: string } | null>(null);
  const [form, setForm] = useState({ baseUrl: '', username: '', password: '' });
  const [error, setError] = useState<string | null>(null);
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : 'Something went wrong');

  const add = useMutation({
    mutationFn: () => apiFetch<{ name: string; key: string }>('/interop/analysers', { method: 'POST', body: JSON.stringify({ name }) }),
    onSuccess: (d) => {
      setNewKey({ name: d.name, key: d.key });
      setName('');
      setError(null);
      void qc.invalidateQueries({ queryKey: ['interop', 'analysers'] });
    },
    onError: fail,
  });
  const revoke = useMutation({
    mutationFn: (id: string) => apiFetch(`/interop/analysers/${id}/revoke`, { method: 'POST' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['interop', 'analysers'] }),
    onError: fail,
  });
  const savePacs = useMutation({
    mutationFn: () =>
      apiFetch('/interop/pacs', {
        method: 'PUT',
        body: JSON.stringify({ baseUrl: form.baseUrl, username: form.username || null, ...(form.password && { password: form.password }) }),
      }),
    onSuccess: () => {
      setForm((f) => ({ ...f, password: '' }));
      setError(null);
      void qc.invalidateQueries({ queryKey: ['interop', 'pacs'] });
    },
    onError: fail,
  });

  const current = pacs.data && pacs.data.configured ? pacs.data : null;

  const Shell = portal === 'org' ? OrgPortal : AdminPortal;

  return (
    <Shell activePage="interop" title="Analysers & PACS">
      <PageHeader title="Analysers & PACS" subtitle="Lab analysers that send results, and the PACS the imaging viewer reads. Results from an analyser still need a person to verify them." />
      {error && (
        <p className="banner banner-warn" role="alert" style={{ marginBottom: 12 }}>
          {error}
        </p>
      )}

      <Card>
        <div className="card-h">
          <h3>Analysers</h3>
        </div>
        {newKey && (
          <div className="banner banner-warn" style={{ margin: '0 20px 12px', display: 'block' }}>
            <b>Key for {newKey.name} — copy it now; it will not be shown again.</b>
            <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
              <code style={{ wordBreak: 'break-all', flex: '1 1 260px' }}>{newKey.key}</code>
              <button type="button" className="btn btn-soft btn-sm" onClick={() => void navigator.clipboard?.writeText(newKey.key)}>
                Copy
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setNewKey(null)}>
                Done
              </button>
            </div>
            <p className="muted" style={{ marginTop: 6 }}>
              The bridge posts each HL7 or ASTM message to <code>/api/v1/integrations/analyser/results</code> with the header <code>Authorization: Device &lt;key&gt;</code>.
            </p>
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim().length >= 2) add.mutate();
          }}
          style={{ display: 'flex', gap: 8, padding: '0 20px 12px', flexWrap: 'wrap' }}
        >
          <input className="input" placeholder="Analyser name, e.g. Sysmex XN-1000" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} style={{ flex: '1 1 220px' }} />
          <button className="btn btn-primary btn-sm" type="submit" disabled={name.trim().length < 2 || add.isPending}>
            Add analyser
          </button>
        </form>
        <PageState loading={devices.isLoading} error={devices.error} onRetry={() => devices.refetch()}>
          <div className="cc-table-wrap">
            <table className="cc-table">
              <thead>
                <tr>
                  <th>Analyser</th>
                  <th>Key starts</th>
                  <th>Last sent</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {(devices.data?.devices ?? []).map((d) => (
                  <tr key={d.id} style={d.active ? undefined : { opacity: 0.55 }}>
                    <td>
                      <b>{d.name}</b> {!d.active && <span className="chip chip-sm">Revoked</span>}
                    </td>
                    <td>
                      <code>{d.keyPrefix}…</code>
                    </td>
                    <td>{when(d.lastSeenAt)}</td>
                    <td style={{ textAlign: 'right' }}>
                      {d.active && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            if (window.confirm(`Revoke ${d.name}? It will be refused from now on; a new key means adding it again.`)) revoke.mutate(d.id);
                          }}
                        >
                          Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </PageState>
      </Card>

      <Card style={{ marginTop: 16 }}>
        <div className="card-h">
          <h3>PACS (DICOMweb)</h3>
        </div>
        <p className="muted" style={{ padding: '0 20px' }}>
          {current ? (
            <>
              Connected to <code>{current.baseUrl}</code>
              {current.username ? ` as ${current.username}` : ''}
              {current.passwordSet ? ' · password stored' : ''} · updated {when(current.updatedAt)}
            </>
          ) : (
            'Not connected. Imaging orders can still carry uploaded images.'
          )}
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            savePacs.mutate();
          }}
          style={{ display: 'grid', gap: 8, padding: '12px 20px 20px', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', alignItems: 'end' }}
        >
          <div className="auth-field">
            <label>DICOMweb address</label>
            <input className="input" placeholder="https://pacs.example.com/dicom-web" value={form.baseUrl} onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} required />
          </div>
          <div className="auth-field">
            <label>Username</label>
            <input className="input" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} autoComplete="off" />
          </div>
          <div className="auth-field">
            <label>Password {current?.passwordSet ? '(leave blank to keep)' : ''}</label>
            <input className="input" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" />
          </div>
          <button className="btn btn-primary btn-sm" type="submit" disabled={!form.baseUrl || savePacs.isPending}>
            Save PACS
          </button>
        </form>
      </Card>
    </Shell>
  );
}
