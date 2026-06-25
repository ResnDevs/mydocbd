import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, PageHeader, useToast } from '@connected-care/ui';
import { DoctorPortal } from '../../layouts/DoctorPortal';
import { PageState } from '../../components/PageState';
import { apiFetch, getApiToken } from '../../lib/api';
import { useAuthedImage } from '../../hooks/useAuthedImage';
import { AvailabilityManager } from '../../components/AvailabilityManager';

type Chamber = { id: string; name: string; city: string; address: string; schedule: string; logoUrl?: string | null };

const MAX = 10;
const blank = { name: '', city: '', address: '', schedule: '' };

/** Per-chamber logo thumbnail + upload — shown on prescriptions for that chamber. */
function ChamberLogoCell({ chamber, onUploaded }: { chamber: Chamber; onUploaded: () => void }) {
  const { showToast } = useToast();
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const src = useAuthedImage(chamber.logoUrl);

  const upload = async (file: File) => {
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const token = getApiToken();
      const res = await fetch(`/api/v1/me/doctor/chambers/${chamber.id}/logo`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd,
      });
      if (!res.ok) throw new Error('Upload failed');
      showToast('Logo updated');
      onUploaded();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      {src ? (
        <img src={src} alt="" style={{ width: 36, height: 36, objectFit: 'contain', borderRadius: 6, border: '1px solid var(--color-border)' }} />
      ) : (
        <div style={{ width: 36, height: 36, borderRadius: 6, border: '1px dashed var(--color-border)' }} />
      )}
      <input
        ref={ref}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void upload(f);
        }}
      />
      <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => ref.current?.click()}>
        {busy ? 'Uploading…' : src ? 'Change' : 'Upload logo'}
      </button>
    </div>
  );
}

export default function ChambersPage() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(blank);

  const { data = [], isLoading, error, refetch } = useQuery({
    queryKey: ['doctor-chambers'],
    queryFn: () => apiFetch<Chamber[]>('/me/doctor/chambers'),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['doctor-chambers'] });
    qc.invalidateQueries({ queryKey: ['chambers'] });
  };

  const add = useMutation({
    mutationFn: () => apiFetch('/me/doctor/chambers', { method: 'POST', body: JSON.stringify(form) }),
    onSuccess: () => {
      setAdding(false);
      setForm(blank);
      invalidate();
      showToast('Chamber added');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed to add chamber'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/me/doctor/chambers/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      invalidate();
      showToast('Chamber removed');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });

  const valid = form.name.trim() && form.city.trim() && form.address.trim();
  const atLimit = data.length >= MAX;

  return (
    <DoctorPortal activePage="chambers" title="Chambers">
      <PageHeader
        title="My Chambers"
        subtitle={`Run up to ${MAX} chambers — ${data.length}/${MAX} used`}
        actions={
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={atLimit && !adding}
            onClick={() => setAdding((v) => !v)}
          >
            {adding ? 'Close' : '+ Add chamber'}
          </button>
        }
      />
      {atLimit && !adding && (
        <p style={{ color: 'var(--color-muted)', fontSize: 13, marginBottom: 12 }}>
          You have reached the {MAX}-chamber limit. Remove one to add another.
        </p>
      )}
      {adding && !atLimit && (
        <Card>
          <div className="card-h"><h3>Add chamber</h3></div>
          <div style={{ padding: 20, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px,1fr))', gap: 12 }}>
            <input className="input" placeholder="Chamber name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <input className="input" placeholder="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            <input className="input" placeholder="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            <input className="input" placeholder="Schedule (e.g. Sat-Mon 6pm)" value={form.schedule} onChange={(e) => setForm({ ...form, schedule: e.target.value })} />
          </div>
          <div style={{ padding: '0 20px 20px', display: 'flex', gap: 10 }}>
            <button type="button" className="btn btn-ghost" onClick={() => setAdding(false)}>Cancel</button>
            <button type="button" className="btn btn-primary" disabled={!valid || add.isPending} onClick={() => add.mutate()}>Add chamber</button>
          </div>
        </Card>
      )}
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        <Card>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5, minWidth: 640 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--color-border)' }}>
                  <th style={{ padding: '14px 20px', textAlign: 'left' }}>Name</th>
                  <th style={{ textAlign: 'left' }}>Logo</th>
                  <th style={{ textAlign: 'left' }}>City</th>
                  <th style={{ textAlign: 'left' }}>Address</th>
                  <th style={{ textAlign: 'left' }}>Schedule</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {data.map((c) => (
                  <tr key={c.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                    <td style={{ padding: '14px 20px', fontWeight: 600 }}>{c.name}</td>
                    <td><ChamberLogoCell chamber={c} onUploaded={invalidate} /></td>
                    <td>{c.city}</td>
                    <td>{c.address}</td>
                    <td>{c.schedule || '—'}</td>
                    <td style={{ padding: '14px 20px', whiteSpace: 'nowrap', textAlign: 'right' }}>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={remove.isPending || data.length <= 1}
                        title={data.length <= 1 ? 'You must keep at least one chamber' : ''}
                        onClick={() => remove.mutate(c.id)}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
                {data.length === 0 && (
                  <tr><td colSpan={6} style={{ padding: 20, color: 'var(--color-muted)' }}>No chambers yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
        {data.length > 0 && (
          <div style={{ marginTop: 18 }}>
            <AvailabilityManager chambers={data.map((c) => ({ id: c.id, name: c.name }))} />
          </div>
        )}
      </PageState>
    </DoctorPortal>
  );
}
