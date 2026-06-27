import { useState } from 'react';
import { Eye, EyeOff, KeyRound, UserCog, UserPlus } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AddActionButton,
  Badge,
  Card,
  Modal,
  ModalField,
  ModalFooter,
  PageHeader,
  useToast,
} from '@connected-care/ui';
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
  passwordPlain?: string | null;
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
  { id: 'assistants', label: 'Assistants', match: (u) => u.role === 'assistant' },
  { id: 'staff', label: 'Platform staff', match: (u) => ['admin', 'backend_admin'].includes(u.role) },
];

function PasswordInput({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="auth-input-wrap">
      <input
        className="input"
        style={{ paddingLeft: 14 }}
        type={show ? 'text' : 'password'}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
      <button
        type="button"
        className="auth-eye"
        onClick={() => setShow((v) => !v)}
        tabIndex={-1}
        aria-label={show ? 'Hide password' : 'Show password'}
      >
        {show ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </div>
  );
}

export default function UsersPage() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [editUser, setEditUser] = useState<UserRow | null>(null);
  const [form, setForm] = useState({ name: '', email: '', phone: '', role: 'doctor' });
  const [resetUser, setResetUser] = useState<UserRow | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [addStaff, setAddStaff] = useState(false);
  const [staffForm, setStaffForm] = useState({
    name: '',
    phone: '',
    email: '',
    password: '',
    role: 'admin' as 'admin' | 'backend_admin',
  });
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
        [u.name, u.phone, u.email ?? '', u.organizationName, u.passwordPlain ?? ''].some((f) =>
          f.toLowerCase().includes(q),
        )),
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
      apiFetch<{ ok: boolean; passwordPlain?: string }>(`/platform/users/${payload.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ password: payload.password }),
      }),
    onSuccess: () => {
      setResetUser(null);
      setNewPassword('');
      qc.invalidateQueries({ queryKey: ['platform-users'] });
      showToast('Password updated');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });

  const createStaff = useMutation({
    mutationFn: () =>
      apiFetch<UserRow>('/platform/staff', {
        method: 'POST',
        body: JSON.stringify(staffForm),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform-users'] });
      setAddStaff(false);
      setStaffForm({ name: '', phone: '', email: '', password: '', role: 'admin' });
      showToast('Platform staff added');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });

  const openEdit = (u: UserRow) => {
    setForm({ name: u.name, email: u.email ?? '', phone: u.phone, role: u.role });
    setEditUser(u);
  };

  const saveEdit = () => {
    if (!editUser) return;
    patch.mutate(
      {
        id: editUser.id,
        body: { name: form.name, email: form.email || null, phone: form.phone, role: form.role },
      },
      { onSuccess: () => setEditUser(null) },
    );
  };

  const isPlatformStaff = (role: string) => role === 'admin' || role === 'backend_admin';

  return (
    <BackendPortal activePage="users" title="User Management">
      <PageHeader
        title="User management"
        subtitle="All users across organizations — passwords visible for internal ops"
        actions={<AddActionButton onClick={() => setAddStaff(true)}>Add platform staff</AddActionButton>}
      />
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
            placeholder="Search name, phone, password…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Card>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5, minWidth: 920 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--color-border)' }}>
                  <th style={{ padding: '14px 20px', textAlign: 'left' }}>Name</th>
                  <th>Mobile</th>
                  <th>Password</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Organization</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={8} style={{ padding: 28, textAlign: 'center', color: 'var(--color-muted)' }}>
                      No users match.
                    </td>
                  </tr>
                )}
                {filtered.map((u) => (
                  <tr key={u.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                    <td style={{ padding: '14px 20px', fontWeight: 600 }}>{u.name}</td>
                    <td className="tnum">{u.phone || '—'}</td>
                    <td>
                      <code style={{ fontSize: 12, wordBreak: 'break-all' }}>{u.passwordPlain ?? '—'}</code>
                    </td>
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
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEdit(u)}>
                        Edit
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setResetUser(u)}>
                        Reset pwd
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={remove.isPending}
                        onClick={() => remove.mutate(u.id)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </PageState>

      <Modal
        open={!!editUser}
        onClose={() => setEditUser(null)}
        title="Edit user"
        subtitle={editUser ? `${editUser.name} · ${editUser.phone}` : undefined}
        icon={UserCog}
        footer={
          <ModalFooter
            onCancel={() => setEditUser(null)}
            primaryLabel="Save changes"
            onPrimary={saveEdit}
            primaryDisabled={patch.isPending}
            loading={patch.isPending}
          />
        }
      >
        <ModalField label="Name">
          <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </ModalField>
        <ModalField label="Mobile (login ID)">
          <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        </ModalField>
        <ModalField label="Email">
          <input
            className="input"
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
        </ModalField>
        <ModalField label="Role">
          <select className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            <option value="doctor">doctor</option>
            <option value="assistant">assistant</option>
            <option value="admin">admin (platform staff)</option>
            <option value="backend_admin">backend_admin (owner)</option>
            <option value="patient">patient</option>
            <option value="org_owner">org_owner</option>
          </select>
        </ModalField>
        {editUser && isPlatformStaff(editUser.role) && (
          <ModalField label="Current password" hint="Visible to backend operators only.">
            <input className="input" readOnly value={editUser.passwordPlain ?? '—'} />
          </ModalField>
        )}
      </Modal>

      <Modal
        open={!!resetUser}
        onClose={() => setResetUser(null)}
        title="Reset password"
        subtitle={resetUser ? `${resetUser.name} · ${resetUser.phone}` : undefined}
        icon={KeyRound}
        footer={
          <ModalFooter
            onCancel={() => setResetUser(null)}
            primaryLabel="Update password"
            onPrimary={() => resetUser && resetPwd.mutate({ id: resetUser.id, password: newPassword })}
            primaryDisabled={newPassword.length < 6 || resetPwd.isPending}
            loading={resetPwd.isPending}
          />
        }
      >
        {resetUser?.passwordPlain && (
          <ModalField label="Current password">
            <input className="input" readOnly value={resetUser.passwordPlain} />
          </ModalField>
        )}
        <ModalField label="New password" hint="Minimum 6 characters. Shown in user management after save.">
          <PasswordInput value={newPassword} onChange={setNewPassword} placeholder="Enter new password" />
        </ModalField>
      </Modal>

      <Modal
        open={addStaff}
        onClose={() => setAddStaff(false)}
        title="Add platform staff"
        subtitle="Create an employee account for the Admin Console (/admin) or Backend Console (/backend)."
        icon={UserPlus}
        size="lg"
        footer={
          <ModalFooter
            onCancel={() => setAddStaff(false)}
            primaryLabel="Create staff"
            onPrimary={() => createStaff.mutate()}
            primaryDisabled={
              staffForm.name.trim().length < 2 ||
              staffForm.phone.trim().length < 10 ||
              staffForm.password.length < 6 ||
              createStaff.isPending
            }
            loading={createStaff.isPending}
          />
        }
      >
        <ModalField label="Full name">
          <input
            className="input"
            value={staffForm.name}
            onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
            placeholder="Employee name"
          />
        </ModalField>
        <ModalField label="Mobile (login ID)" hint="11-digit Bangladesh mobile, e.g. 017XXXXXXXX">
          <input
            className="input"
            value={staffForm.phone}
            onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })}
            placeholder="01XXXXXXXXX"
          />
        </ModalField>
        <ModalField label="Email (optional)">
          <input
            className="input"
            type="email"
            value={staffForm.email}
            onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
          />
        </ModalField>
        <ModalField label="Password" hint="Stored visibly in backend user management for internal ops.">
          <PasswordInput
            value={staffForm.password}
            onChange={(v) => setStaffForm({ ...staffForm, password: v })}
            placeholder="Min 6 characters"
          />
        </ModalField>
        <ModalField label="Role">
          <select
            className="input"
            value={staffForm.role}
            onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value as 'admin' | 'backend_admin' })}
          >
            <option value="admin">admin — platform staff (/admin)</option>
            <option value="backend_admin">backend_admin — full owner (/backend)</option>
          </select>
        </ModalField>
      </Modal>
    </BackendPortal>
  );
}
