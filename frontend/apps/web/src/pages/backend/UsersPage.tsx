import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { BackendPortal } from '../../layouts/BackendPortal';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';

type UserRow = {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  role: string;
  active: boolean;
  organizationName: string;
  organizationKind?: string;
  createdAt: string;
};

type Segment = 'all' | 'patients' | 'doctors' | 'org_doctors' | 'organizations' | 'assistants' | 'staff';

const SEGMENTS: { id: Segment; label: string; match: (u: UserRow) => boolean }[] = [
  { id: 'all', label: 'All', match: () => true },
  { id: 'organizations', label: 'Organizations', match: (u) => u.role === 'org_owner' },
  { id: 'org_doctors', label: 'Org doctors', match: (u) => u.role === 'doctor' && u.organizationKind === 'org' },
  { id: 'doctors', label: 'Solo doctors', match: (u) => u.role === 'doctor' && u.organizationKind !== 'org' },
  { id: 'patients', label: 'Patients', match: (u) => u.role === 'patient' },
  // Assistants belong to a doctor/organization — not platform staff.
  { id: 'assistants', label: 'Assistants', match: (u) => u.role === 'assistant' },
  { id: 'staff', label: 'Platform staff', match: (u) => ['admin', 'backend_admin'].includes(u.role) },
];

export default function UsersPage() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [editUser, setEditUser] = useState<UserRow | null>(null);
  const [form, setForm] = useState({ name: '', email: '', role: 'doctor' });
  const [resetUser, setResetUser] = useState<UserRow | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [segment, setSegment] = useState<Segment>('all');
  const [search, setSearch] = useState('');

  const { data = [], isLoading, error, refetch } = useQuery({
    queryKey: ['platform-users'],
    queryFn: () => apiFetch<UserRow[]>('/platform/users'),
  });

  const q = search.trim().toLowerCase();
  const segMatch = SEGMENTS.find((s) => s.id === segment)?.match ?? (() => true);
  const filtered = data.filter(
    (u) =>
      segMatch(u) &&
      (!q ||
        [u.name, u.phone, u.email ?? '', u.organizationName].some((f) => f.toLowerCase().includes(q))),
  );

  const patch = useMutation({
    mutationFn: (payload: { id: string; body: Record<string, unknown> }) =>
      apiFetch(`/platform/users/${payload.id}`, { method: 'PATCH', body: JSON.stringify(payload.body) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform-users'] });
      showToast('User updated');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });

  const toggleActive = (u: UserRow) => {
    patch.mutate({ id: u.id, body: { active: !u.active } });
  };

  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/platform/users/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform-users'] });
      showToast('User deleted');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });

  const resetPwd = useMutation({
    mutationFn: (payload: { id: string; password: string }) =>
      apiFetch(`/platform/users/${payload.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ password: payload.password }),
      }),
    onSuccess: () => {
      setResetUser(null);
      setNewPassword('');
      showToast('Password reset');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });

  const openEdit = (u: UserRow) => {
    setForm({ name: u.name, email: u.email ?? '', role: u.role });
    setEditUser(u);
  };

  const saveEdit = () => {
    if (!editUser) return;
    patch.mutate(
      { id: editUser.id, body: { name: form.name, email: form.email || null, role: form.role } },
      { onSuccess: () => setEditUser(null) },
    );
  };

  return (
    <BackendPortal activePage="users" title="User Management">
      <PageHeader title="User management" subtitle="All users across organizations — mobile or email login" />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14, alignItems: 'center' }}>
          {SEGMENTS.map((s) => {
            const count = data.filter(s.match).length;
            return (
              <button
                key={s.id}
                type="button"
                className={`chip${segment === s.id ? ' active' : ''}`}
                onClick={() => setSegment(s.id)}
              >
                {s.label} <span className="cnt">{count}</span>
              </button>
            );
          })}
          <input
            className="input"
            style={{ marginLeft: 'auto', maxWidth: 280, minWidth: 180 }}
            placeholder="Search name, phone, email, org…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Card>
          <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5, minWidth: 760 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--color-border)' }}>
                <th style={{ padding: '14px 20px', textAlign: 'left' }}>Name</th>
                <th>Mobile</th>
                <th>Email</th>
                <th>Role</th>
                <th>Organization</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr><td colSpan={7} style={{ padding: 28, textAlign: 'center', color: 'var(--color-muted)' }}>No users match.</td></tr>
              )}
              {filtered.map((u) => (
                <tr key={u.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                  <td style={{ padding: '14px 20px', fontWeight: 600 }}>{u.name}</td>
                  <td className="tnum">{u.phone || '—'}</td>
                  <td>{u.email ?? '—'}</td>
                  <td>
                    <Badge variant="blue">{u.role}</Badge>
                  </td>
                  <td>{u.organizationName}</td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={patch.isPending}
                      onClick={() => toggleActive(u)}
                    >
                      <Badge variant={u.active ? 'success' : 'orange'}>{u.active ? 'Active' : 'Inactive'}</Badge>
                    </button>
                  </td>
                  <td style={{ padding: '14px 20px', whiteSpace: 'nowrap' }}>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEdit(u)}>Edit</button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setResetUser(u)}>Reset pwd</button>
                    <button type="button" className="btn btn-ghost btn-sm" disabled={remove.isPending} onClick={() => remove.mutate(u.id)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </Card>
      </PageState>

      {editUser && (
        <div className="modal-overlay" role="presentation" onClick={() => setEditUser(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Edit user</h3>
            <div className="auth-field">
              <label>Name</label>
              <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="auth-field">
              <label>Email</label>
              <input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div className="auth-field">
              <label>Role</label>
              <select className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                <option value="doctor">doctor</option>
                <option value="assistant">assistant</option>
                <option value="admin">admin</option>
                <option value="patient">patient</option>
              </select>
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setEditUser(null)}>Cancel</button>
              <button type="button" className="btn btn-primary" disabled={patch.isPending} onClick={saveEdit}>Save</button>
            </div>
          </div>
        </div>
      )}

      {resetUser && (
        <div className="modal-overlay" role="presentation" onClick={() => setResetUser(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Reset password — {resetUser.name}</h3>
            <div className="auth-field">
              <label>New password</label>
              <input className="input" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setResetUser(null)}>Cancel</button>
              <button type="button" className="btn btn-primary" disabled={newPassword.length < 6 || resetPwd.isPending} onClick={() => resetPwd.mutate({ id: resetUser.id, password: newPassword })}>Reset</button>
            </div>
          </div>
        </div>
      )}
    </BackendPortal>
  );
}
