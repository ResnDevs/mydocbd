import { useEffect, useState } from 'react';
import { Badge, Card, PageHeader, useModal, useToast } from '@connected-care/ui';
import { BloodPortalShell } from '../../../layouts/BloodPortalShell';
import { PageState } from '../../../components/PageState';
import { TablePagination } from '../../../components/TablePagination';
import { BloodFormField } from '../../../components/blood/BloodFormField';
import {
  BLOOD_GROUPS,
  adminCreateDonor,
  adminDeactivateDonor,
  adminExportDonors,
  adminListDonors,
  adminUpdateDonor,
  type BloodDonor,
} from '../../../lib/blood';
import { BD_DISTRICTS } from '../../../lib/constants';

const emptyForm = {
  name: '',
  username: '',
  mobile: '',
  bloodGroup: 'O+',
  address: '',
  area: '',
  district: '',
  division: '',
  gender: '',
  availability: 'available',
  lastDonationAt: '',
  donationCount: '',
};

const DONOR_FIELDS: { key: keyof typeof emptyForm; label: string; hint?: string }[] = [
  { key: 'name', label: 'Full name' },
  { key: 'username', label: 'Username', hint: 'Optional login ID' },
  { key: 'mobile', label: 'Mobile' },
  { key: 'bloodGroup', label: 'Blood group' },
  { key: 'address', label: 'Address' },
  { key: 'area', label: 'Area' },
  { key: 'district', label: 'District' },
  { key: 'division', label: 'Division' },
  { key: 'gender', label: 'Gender' },
  { key: 'availability', label: 'Availability' },
  { key: 'lastDonationAt', label: 'Last donation', hint: 'YYYY-MM-DD' },
  { key: 'donationCount', label: 'Donation count', hint: 'Read-only on edit — use portal record' },
];

export default function BloodDonorsPage() {
  const [page, setPage] = useState(1);
  const [bloodGroup, setBloodGroup] = useState('');
  const [district, setDistrict] = useState('');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('bloodGroup');
  const [data, setData] = useState<{ items: BloodDonor[]; total: number; totalPages: number; page: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [editId, setEditId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const { showToast } = useToast();
  const { confirm } = useModal();

  const load = () => {
    setLoading(true);
    adminListDonors({ page, bloodGroup, district, q, sort, active: 'all' })
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e : new Error('Load failed')))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [page, bloodGroup, district, q, sort]);

  const save = async () => {
    setSaving(true);
    try {
      if (editId) await adminUpdateDonor(editId, {
        ...form,
        lastDonationAt: form.lastDonationAt ? new Date(form.lastDonationAt).toISOString() : null,
      });
      else await adminCreateDonor({
        ...form,
        lastDonationAt: form.lastDonationAt ? new Date(form.lastDonationAt).toISOString() : null,
      });
      setShowForm(false);
      setEditId(null);
      setForm(emptyForm);
      showToast(editId ? 'Donor updated' : 'Donor added');
      load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (d: BloodDonor) => {
    setEditId(d.id);
    setForm({
      name: d.name,
      username: d.username ?? '',
      mobile: d.mobile,
      bloodGroup: d.bloodGroup,
      address: d.address ?? '',
      area: d.area ?? '',
      district: d.district ?? '',
      division: d.division ?? '',
      gender: d.gender ?? '',
      availability: d.availability,
      lastDonationAt: d.lastDonationAt?.slice(0, 10) ?? '',
      donationCount: String(d.donationCount ?? 0),
    });
    setShowForm(true);
  };

  const handleDeactivate = async (d: BloodDonor) => {
    const ok = await confirm({
      title: 'Deactivate donor',
      body: `Remove ${d.name} from the public directory? They can be reactivated later.`,
      confirmLabel: 'Deactivate',
    });
    if (!ok) return;
    try {
      await adminDeactivateDonor(d.id);
      showToast(`${d.name} deactivated`);
      load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Deactivate failed');
    }
  };

  const exportCsv = async () => {
    try {
      const { csv, count } = await adminExportDonors({ bloodGroup, district, q, sort });
      const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `blood-donors-${new Date().toISOString().slice(0, 10)}-${count}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Exported ${count} donor${count === 1 ? '' : 's'}`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Export failed');
    }
  };

  return (
    <BloodPortalShell activePage="blood-donors" title="Blood donors">
      <PageHeader title="Blood donors" subtitle="Manage donor registry — filter, export, approve or deactivate" />
      <div className="blood-admin-toolbar">
        <select
          className="input"
          aria-label="Filter by blood group"
          value={bloodGroup}
          onChange={(e) => {
            setBloodGroup(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All groups</option>
          {BLOOD_GROUPS.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
        <input
          className="input"
          placeholder="District"
          aria-label="Filter by district"
          value={district}
          onChange={(e) => {
            setDistrict(e.target.value);
            setPage(1);
          }}
        />
        <input
          className="input"
          placeholder="Search name or mobile"
          aria-label="Search donors"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
        <select className="input" aria-label="Sort donors" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="bloodGroup">Sort: blood group</option>
          <option value="district">Sort: district</option>
          <option value="donationCount">Sort: most donations</option>
        </select>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setShowForm(true);
            setEditId(null);
            setForm(emptyForm);
          }}
        >
          Add donor
        </button>
        <button type="button" className="btn btn-soft" onClick={() => void exportCsv()}>
          Export CSV
        </button>
      </div>

      {showForm && (
        <Card>
          <div style={{ padding: 20, marginBottom: 16 }}>
            <h3>{editId ? 'Edit donor' : 'New donor'}</h3>
            <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
              {DONOR_FIELDS.map(({ key, label, hint }) => (
                <BloodFormField key={key} label={label} hint={hint}>
                  {key === 'bloodGroup' ? (
                    <select
                      className="input"
                      value={form.bloodGroup}
                      onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}
                    >
                      {BLOOD_GROUPS.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  ) : key === 'availability' ? (
                    <select
                      className="input"
                      value={form.availability}
                      onChange={(e) => setForm({ ...form, availability: e.target.value })}
                    >
                      <option value="available">Available</option>
                      <option value="unavailable">Unavailable</option>
                    </select>
                  ) : key === 'district' ? (
                    <select
                      className="input"
                      value={form.district}
                      onChange={(e) => setForm({ ...form, district: e.target.value })}
                    >
                      <option value="">Select…</option>
                      {BD_DISTRICTS.map((d) => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                  ) : key === 'lastDonationAt' ? (
                    <input
                      className="input"
                      type="date"
                      value={form.lastDonationAt}
                      onChange={(e) => setForm({ ...form, lastDonationAt: e.target.value })}
                    />
                  ) : key === 'donationCount' ? (
                    <input className="input" value={form.donationCount} readOnly />
                  ) : (
                    <input
                      className="input"
                      value={form[key]}
                      onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                    />
                  )}
                </BloodFormField>
              ))}
            </div>
            <div style={{ marginTop: 12, display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void save()}>
                {saving ? 'Saving…' : 'Save'}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setShowForm(false)}>
                Cancel
              </button>
            </div>
          </div>
        </Card>
      )}

      <PageState loading={loading} error={error} onRetry={load} empty={!data?.items.length} emptyTitle="No donors">
        <Card>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Mobile</th>
                  <th>Group</th>
                  <th>Location</th>
                  <th>Last donation</th>
                  <th>Donations</th>
                  <th>Status</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {data?.items.map((d) => (
                  <tr key={d.id}>
                    <td>
                      {d.name}
                      {!d.active && (
                        <>
                          {' '}
                          <Badge variant="muted" dot={false}>
                            Inactive
                          </Badge>
                        </>
                      )}
                    </td>
                    <td>{d.mobile}</td>
                    <td>
                      <Badge variant="danger" dot={false}>
                        {d.bloodGroup}
                      </Badge>
                    </td>
                    <td>{[d.area, d.district].filter(Boolean).join(', ') || '—'}</td>
                    <td>{d.lastDonationAt ? d.lastDonationAt.slice(0, 10) : '—'}</td>
                    <td>{d.donationCount ?? 0}</td>
                    <td>
                      {d.availability === 'available' ? (
                        <Badge variant="success" dot={false}>
                          Available
                        </Badge>
                      ) : (
                        <Badge variant="muted" dot={false}>
                          Unavailable
                        </Badge>
                      )}
                    </td>
                    <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button type="button" className="btn btn-soft btn-sm" onClick={() => startEdit(d)}>
                        Edit
                      </button>
                      {d.active && (
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => void handleDeactivate(d)}>
                          Deactivate
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data && <TablePagination page={data.page} totalPages={data.totalPages} total={data.total} onPage={setPage} />}
        </Card>
      </PageState>
    </BloodPortalShell>
  );
}
