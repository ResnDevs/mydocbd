import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { OrgPortal } from '../../layouts/OrgPortal';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';

type OrgDoctor = {
  id: string;
  name: string;
  phone: string;
  spec: string;
  active: boolean;
  external?: boolean;
  chambers: { id: string; name: string; city: string; active?: boolean }[];
};

const blank = {
  name: '',
  phone: '',
  password: '',
  specialty: '',
  bmdc: '',
  chamberName: '',
  chamberCity: '',
  chamberAddress: '',
  chamberSchedule: '',
};

export default function OrgDoctorsPage() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(blank);

  const { data = [], isLoading, error, refetch } = useQuery({
    queryKey: ['org-doctors'],
    queryFn: () => apiFetch<OrgDoctor[]>('/org/doctors'),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['org-doctors'] });
    qc.invalidateQueries({ queryKey: ['org-overview'] });
  };

  const add = useMutation({
    mutationFn: () =>
      apiFetch<{ merged?: boolean; external?: boolean }>('/org/doctors', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name,
          phone: form.phone,
          password: form.password || undefined,
          specialty: form.specialty,
          bmdc: form.bmdc || undefined,
          chamber: {
            name: form.chamberName,
            city: form.chamberCity,
            address: form.chamberAddress,
            schedule: form.chamberSchedule,
          },
        }),
      }),
    onSuccess: (res) => {
      setAdding(false);
      setForm(blank);
      invalidate();
      showToast(res?.merged ? 'Existing doctor added as a new chamber' : 'Doctor added');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed to add doctor'),
  });

  const toggle = useMutation({
    mutationFn: (d: OrgDoctor) =>
      apiFetch(`/org/doctors/${d.id}/active`, { method: 'PATCH', body: JSON.stringify({ active: !d.active }) }),
    onSuccess: () => {
      invalidate();
      showToast('Doctor updated');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });

  // Password is required only for a brand-new doctor; when the phone matches an existing
  // doctor the backend attaches a chamber to their account and ignores it.
  const valid =
    form.name && form.phone && form.specialty &&
    form.chamberName && form.chamberCity && form.chamberAddress && form.chamberSchedule;

  return (
    <OrgPortal activePage="doctors" title="Doctors">
      <PageHeader
        title="Doctors"
        subtitle="Manage your organization's doctors — each is billed per seat"
        actions={
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setAdding((v) => !v)}>
            {adding ? 'Close' : '+ Add doctor'}
          </button>
        }
      />
      {adding && (
        <Card>
          <div className="card-h"><h3>Add doctor</h3></div>
          <div style={{ padding: 20, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px,1fr))', gap: 12 }}>
            <input className="input" placeholder="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <input className="input" placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <input className="input" type="password" placeholder="Temp password (min 6)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            <input className="input" placeholder="Specialty" value={form.specialty} onChange={(e) => setForm({ ...form, specialty: e.target.value })} />
            <input className="input" placeholder="BMDC (optional)" value={form.bmdc} onChange={(e) => setForm({ ...form, bmdc: e.target.value })} />
          </div>
          <div style={{ padding: '0 20px 8px', fontSize: 12.5, fontWeight: 600, color: 'var(--color-muted)' }}>First chamber (required)</div>
          <div style={{ padding: '0 20px 16px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px,1fr))', gap: 12 }}>
            <input className="input" placeholder="Chamber name" value={form.chamberName} onChange={(e) => setForm({ ...form, chamberName: e.target.value })} />
            <input className="input" placeholder="City" value={form.chamberCity} onChange={(e) => setForm({ ...form, chamberCity: e.target.value })} />
            <input className="input" placeholder="Address" value={form.chamberAddress} onChange={(e) => setForm({ ...form, chamberAddress: e.target.value })} />
            <input className="input" placeholder="Schedule (e.g. Sat–Thu 6–9 PM)" value={form.chamberSchedule} onChange={(e) => setForm({ ...form, chamberSchedule: e.target.value })} />
          </div>
          <div style={{ padding: '0 20px 18px' }}>
            <button type="button" className="btn btn-primary" disabled={!valid || add.isPending} onClick={() => add.mutate()}>
              {add.isPending ? 'Adding…' : 'Add doctor'}
            </button>
          </div>
        </Card>
      )}
      <div style={{ height: 14 }} />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        <Card>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5, minWidth: 640 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--color-border)' }}>
                  <th style={{ padding: '14px 20px', textAlign: 'left' }}>Name</th>
                  <th style={{ textAlign: 'left' }}>Specialty</th>
                  <th style={{ textAlign: 'left' }}>Phone</th>
                  <th style={{ textAlign: 'left' }}>Chambers</th>
                  <th style={{ textAlign: 'left' }}>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.map((d) => (
                  <tr key={d.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                    <td style={{ padding: '14px 20px', fontWeight: 600 }}>
                      {d.name}
                      {d.external && (
                        <span style={{ marginLeft: 8 }}><Badge variant="blue">Shared</Badge></span>
                      )}
                    </td>
                    <td>{d.spec}</td>
                    <td className="tnum">{d.phone}</td>
                    <td>{d.chambers.map((c) => c.name).join(', ') || '—'}</td>
                    <td><Badge variant={d.active ? 'success' : 'orange'}>{d.active ? 'Active' : 'Suspended'}</Badge></td>
                    <td style={{ padding: '14px 20px', whiteSpace: 'nowrap', textAlign: 'right' }}>
                      <button type="button" className="btn btn-ghost btn-sm" disabled={toggle.isPending} onClick={() => toggle.mutate(d)}>
                        {d.active ? 'Suspend' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
                {data.length === 0 && (
                  <tr><td colSpan={6} style={{ padding: 24, textAlign: 'center', color: 'var(--color-muted)' }}>No doctors yet — add your first.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </PageState>
    </OrgPortal>
  );
}
