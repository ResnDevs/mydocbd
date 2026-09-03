import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Crown, Search } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, KpiTile, PageHeader, useToast } from '@connected-care/ui';
import { BackendPortal } from '../../layouts/BackendPortal';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';
import { getSession } from '../../lib/session';

type Plan = { id: string; name: string; priceBdt: number; active: boolean };

type PlatformDoctor = {
  id: string;
  name: string;
  phone: string;
  spec: string;
  active: boolean;
  orgName: string;
  orgKind: string;
  subscription: {
    status: string;
    planId: string | null;
    plan: string | null;
    renewsAt: string | null;
    note: string | null;
  } | null;
};

const ACTIVE = new Set(['active', 'trialing']);

export default function PremiumAccountsPage() {
  const isPlatform = getSession()?.user?.orgSlug === 'connected-care-platform';
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'all' | 'premium' | 'trial' | 'blocked'>('all');
  const [edit, setEdit] = useState<PlatformDoctor | null>(null);
  const [form, setForm] = useState({ status: 'active', planId: '', renewsAt: '', note: '' });

  const { data: doctors = [], isLoading, error, refetch } = useQuery({
    queryKey: ['platform-doctors'],
    queryFn: () => apiFetch<PlatformDoctor[]>('/platform/doctors'),
    enabled: isPlatform,
  });

  const { data: plans = [] } = useQuery({
    queryKey: ['platform-plans'],
    queryFn: () => apiFetch<Plan[]>('/platform/plans'),
    enabled: isPlatform,
  });

  const save = useMutation({
    mutationFn: () =>
      apiFetch(`/platform/doctors/${edit!.id}/subscription`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: form.status,
          planId: form.planId || null,
          renewsAt: form.renewsAt || null,
          note: form.note || null,
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform-doctors'] });
      setEdit(null);
      showToast('Premium access updated');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Update failed'),
  });

  const stats = useMemo(() => {
    let premium = 0;
    let trial = 0;
    let blocked = 0;
    for (const d of doctors) {
      const status = d.subscription?.status ?? 'trialing';
      if (status === 'trialing' && !d.subscription?.planId) trial += 1;
      else if (ACTIVE.has(status)) premium += 1;
      else blocked += 1;
    }
    return { total: doctors.length, premium, trial, blocked };
  }, [doctors]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return doctors.filter((d) => {
      const status = d.subscription?.status ?? 'trialing';
      const isTrial = status === 'trialing' && !d.subscription?.planId;
      const isPremium = ACTIVE.has(status) && !isTrial;
      const isBlocked = !ACTIVE.has(status);
      if (filter === 'premium' && !isPremium) return false;
      if (filter === 'trial' && !isTrial) return false;
      if (filter === 'blocked' && !isBlocked) return false;
      if (!needle) return true;
      return (
        d.name.toLowerCase().includes(needle) ||
        d.phone.includes(needle) ||
        d.orgName.toLowerCase().includes(needle) ||
        (d.subscription?.plan ?? '').toLowerCase().includes(needle)
      );
    });
  }, [doctors, filter, q]);

  const openEdit = (d: PlatformDoctor) => {
    setForm({
      status: d.subscription?.status ?? 'trialing',
      planId: d.subscription?.planId ?? '',
      renewsAt: d.subscription?.renewsAt?.slice(0, 10) ?? '',
      note: d.subscription?.note ?? '',
    });
    setEdit(d);
  };

  if (!isPlatform) {
    return (
      <BackendPortal activePage="premium" title="Premium accounts">
        <PageHeader title="Premium accounts" subtitle="Platform owner only" />
        <Card>
          <p style={{ padding: 20 }} className="muted">
            Switch to the platform organization to grant, renew, or suspend doctor premium access. Clinic admins can manage
            doctors inside <Link to="/backend/doctors">Doctors</Link>.
          </p>
        </Card>
      </BackendPortal>
    );
  }

  return (
    <BackendPortal activePage="premium" title="Premium accounts">
      <PageHeader
        title="Premium accounts"
        subtitle="Grant, renew, or suspend doctor premium access across every organization"
        actions={
          <>
            <Link to="/backend/subscriptions" className="btn btn-soft btn-sm">
              Plans
            </Link>
            <Link to="/backend/feature-flags" className="btn btn-soft btn-sm">
              Feature flags
            </Link>
            <Link to="/backend/organizations" className="btn btn-primary btn-sm">
              Org subscriptions
            </Link>
          </>
        }
      />

      <div className="grid-4" style={{ marginBottom: 16 }}>
        <KpiTile value={stats.total} label="Doctors" icon={<Crown size={20} />} iconBg="rgba(140,185,243,.16)" iconColor="#8CB9F3" />
        <KpiTile value={stats.premium} label="Premium active" icon={<Crown size={20} />} iconBg="rgba(166,204,193,.18)" iconColor="#A6CCC1" />
        <KpiTile value={stats.trial} label="On trial" icon={<Crown size={20} />} iconBg="rgba(237,215,104,.18)" iconColor="#EDD768" />
        <KpiTile value={stats.blocked} label="Blocked" icon={<Crown size={20} />} iconBg="rgba(230,195,204,.2)" iconColor="#E6C3CC" />
      </div>

      <Card>
        <div className="card-h" style={{ gap: 10, flexWrap: 'wrap' }}>
          <h3>Doctor access control</h3>
          <Badge>{filtered.length}</Badge>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {(['all', 'premium', 'trial', 'blocked'] as const).map((f) => (
              <button key={f} type="button" className={`chip${filter === f ? ' active' : ''}`} onClick={() => setFilter(f)}>
                {f}
              </button>
            ))}
            <label className="bigsearch" style={{ minWidth: 200, margin: 0, padding: '6px 10px' }}>
              <Search size={16} />
              <input
                placeholder="Search name, phone, org, plan…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                style={{ fontSize: 13 }}
              />
            </label>
          </div>
        </div>

        <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Doctor</th>
                  <th>Organization</th>
                  <th>Plan</th>
                  <th>Status</th>
                  <th>Renews</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((d) => {
                  const status = d.subscription?.status ?? 'trialing';
                  const active = ACTIVE.has(status);
                  return (
                    <tr key={d.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{d.name}</div>
                        <div className="muted" style={{ fontSize: 12 }}>
                          {d.phone} · {d.spec}
                        </div>
                      </td>
                      <td>
                        {d.orgName}
                        <div className="muted" style={{ fontSize: 12 }}>
                          {d.orgKind}
                        </div>
                      </td>
                      <td>{d.subscription?.plan ?? '—'}</td>
                      <td>
                        <Badge variant={active ? 'success' : 'orange'}>{status}</Badge>
                        {!d.active && (
                          <span className="muted" style={{ marginLeft: 6, fontSize: 12 }}>
                            login off
                          </span>
                        )}
                      </td>
                      <td>{d.subscription?.renewsAt?.slice(0, 10) ?? '—'}</td>
                      <td>
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => openEdit(d)}>
                          Control
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </PageState>
      </Card>

      {edit && (
        <div className="modal-overlay" role="presentation" onClick={() => setEdit(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Premium control — {edit.name}</h3>
            <p className="muted" style={{ fontSize: 12.5, marginTop: -4 }}>
              Offline payment, complimentary access, or suspend prescribing for this doctor.
            </p>
            <div className="auth-field">
              <label>Status</label>
              <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="active">active — full premium access</option>
                <option value="trialing">trialing — full access</option>
                <option value="past_due">past_due — blocked</option>
                <option value="cancelled">cancelled — blocked</option>
              </select>
            </div>
            <div className="auth-field">
              <label>Plan</label>
              <select className="input" value={form.planId} onChange={(e) => setForm({ ...form, planId: e.target.value })}>
                <option value="">No plan</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · ৳{p.priceBdt.toLocaleString()}/mo
                  </option>
                ))}
              </select>
            </div>
            <div className="auth-field">
              <label>Valid until</label>
              <input
                type="date"
                className="input"
                value={form.renewsAt}
                onChange={(e) => setForm({ ...form, renewsAt: e.target.value })}
              />
            </div>
            <div className="auth-field">
              <label>Internal note</label>
              <input
                className="input"
                value={form.note}
                placeholder="Paid cash / bKash trx / complimentary"
                onChange={(e) => setForm({ ...form, note: e.target.value })}
              />
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setEdit(null)}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>
                Save access
              </button>
            </div>
          </div>
        </div>
      )}
    </BackendPortal>
  );
}
