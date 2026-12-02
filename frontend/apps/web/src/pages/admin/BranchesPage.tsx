import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, PageHeader } from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { OrgPortal } from '../../layouts/OrgPortal';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';

interface Branch {
  id: string;
  name: string;
  code: string | null;
  address: string | null;
  isDefault: boolean;
  active: boolean;
  counts: { members: number; chambers: number; wards: number; theatres: number; inventoryItems: number; equipment: number; employees: number };
}
interface Staff {
  id: string;
  name: string;
  role: string;
}

// Lists here are the whole clinic's, whatever the top-bar switcher shows.
const ALL = { headers: { 'x-branch-id': '' } };

/**
 * Branches of the clinic and who works at which. Someone with no branch ticked
 * works at all of them; ticking one confines them to it. Only staff who work at
 * every branch can change either -- the server refuses anyone else.
 */
export default function BranchesPage({ portal = 'admin' }: { portal?: 'admin' | 'org' }) {
  const qc = useQueryClient();
  const branches = useQuery({ queryKey: ['branches', 'all'], queryFn: () => apiFetch<{ branches: Branch[] }>('/branches', ALL) });
  const staff = useQuery({ queryKey: ['admin', 'staff', 'for-branches'], queryFn: () => apiFetch<Staff[]>('/admin/staff', ALL) });
  const assignments = useQuery({
    queryKey: ['branches', 'assignments'],
    queryFn: () => apiFetch<{ assignments: Array<{ userId: string; branchId: string }> }>('/branches/assignments', ALL),
  });
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['branches'] });
  };
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : 'Something went wrong');

  const create = useMutation({
    mutationFn: () => apiFetch('/branches', { method: 'POST', body: JSON.stringify({ name }) }),
    onSuccess: () => {
      setName('');
      setError(null);
      refresh();
    },
    onError: fail,
  });
  const patch = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) => apiFetch(`/branches/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: () => {
      setError(null);
      refresh();
    },
    onError: fail,
  });
  const assign = useMutation({
    mutationFn: ({ userId, branchIds }: { userId: string; branchIds: string[] }) =>
      apiFetch(`/users/${userId}/branches`, { method: 'PUT', body: JSON.stringify({ branchIds }) }),
    onSuccess: () => {
      setError(null);
      refresh();
    },
    onError: fail,
  });

  const list = branches.data?.branches ?? [];
  const open = list.filter((b) => b.active);
  const byUser = new Map<string, string[]>();
  for (const a of assignments.data?.assignments ?? []) byUser.set(a.userId, [...(byUser.get(a.userId) ?? []), a.branchId]);

  const toggle = (userId: string, branchId: string) => {
    const now = byUser.get(userId) ?? [];
    const next = now.includes(branchId) ? now.filter((b) => b !== branchId) : [...now, branchId];
    assign.mutate({ userId, branchIds: next });
  };

  const Shell = portal === 'org' ? OrgPortal : AdminPortal;

  return (
    <Shell activePage="branches" title="Branches">
      <PageHeader title="Branches" subtitle="Sites of this clinic, and which staff work at each. Patients and their records are shared by every branch." />
      {error && (
        <p className="banner banner-warn" role="alert" style={{ marginBottom: 12 }}>
          {error}
        </p>
      )}
      <PageState loading={branches.isLoading} error={branches.error} onRetry={() => branches.refetch()}>
        <Card>
          <div className="card-h">
            <h3>Branches</h3>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim()) create.mutate();
            }}
            style={{ display: 'flex', gap: 8, padding: '12px 20px', flexWrap: 'wrap' }}
          >
            <input className="input" placeholder="New branch name, e.g. Uttara" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} style={{ flex: '1 1 220px' }} />
            <button className="btn btn-primary btn-sm" type="submit" disabled={!name.trim() || create.isPending}>
              Add branch
            </button>
          </form>
          <div className="cc-table-wrap">
            <table className="cc-table">
              <thead>
                <tr>
                  <th>Branch</th>
                  <th>Chambers</th>
                  <th>Wards</th>
                  <th>Theatres</th>
                  <th>Stock items</th>
                  <th>Equipment</th>
                  <th>Employees</th>
                  <th>Assigned staff</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.map((b) => (
                  <tr key={b.id} style={b.active ? undefined : { opacity: 0.55 }}>
                    <td>
                      <b>{b.name}</b> {b.isDefault && <span className="chip chip-sm">Default</span>} {!b.active && <span className="chip chip-sm">Closed</span>}
                    </td>
                    <td>{b.counts.chambers}</td>
                    <td>{b.counts.wards}</td>
                    <td>{b.counts.theatres}</td>
                    <td>{b.counts.inventoryItems}</td>
                    <td>{b.counts.equipment}</td>
                    <td>{b.counts.employees}</td>
                    <td>{b.counts.members}</td>
                    <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          const next = window.prompt('Rename branch', b.name)?.trim();
                          if (next && next !== b.name) patch.mutate({ id: b.id, body: { name: next } });
                        }}
                      >
                        Rename
                      </button>
                      {!b.isDefault && b.active && (
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => patch.mutate({ id: b.id, body: { isDefault: true } })}>
                          Make default
                        </button>
                      )}
                      {!b.isDefault && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            if (!b.active || window.confirm(`Close ${b.name}? Its records stay; nothing new can be added to it, and staff assigned only to it will see nothing until reassigned.`)) {
                              patch.mutate({ id: b.id, body: { active: !b.active } });
                            }
                          }}
                        >
                          {b.active ? 'Close' : 'Reopen'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        {open.length > 1 && (
          <Card style={{ marginTop: 16 }}>
            <div className="card-h">
              <h3>Who works where</h3>
            </div>
            <p className="muted" style={{ padding: '0 20px 8px' }}>
              Tick the branches a member of staff works at. With none ticked they work at every branch.
            </p>
            <PageState loading={staff.isLoading || assignments.isLoading} error={staff.error ?? assignments.error} onRetry={() => staff.refetch()}>
              <div className="cc-table-wrap">
                <table className="cc-table">
                  <thead>
                    <tr>
                      <th>Staff</th>
                      {open.map((b) => (
                        <th key={b.id}>{b.name}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(staff.data ?? []).map((s) => {
                      const mine = byUser.get(s.id) ?? [];
                      return (
                        <tr key={s.id}>
                          <td>
                            <b>{s.name}</b> <span className="muted">· {s.role}</span>
                            {mine.length === 0 && <span className="chip chip-sm" style={{ marginLeft: 6 }}>Every branch</span>}
                          </td>
                          {open.map((b) => (
                            <td key={b.id}>
                              <input
                                type="checkbox"
                                aria-label={`${s.name} works at ${b.name}`}
                                checked={mine.includes(b.id)}
                                disabled={assign.isPending}
                                onChange={() => toggle(s.id, b.id)}
                              />
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </PageState>
          </Card>
        )}
      </PageState>
    </Shell>
  );
}
