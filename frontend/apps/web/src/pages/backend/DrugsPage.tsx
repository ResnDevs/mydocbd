import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, PageHeader, useToast } from '@connected-care/ui';
import { BackendPortal } from '../../layouts/BackendPortal';
import { usePortalT } from '../../context/PortalI18nContext';
import { apiFetch, getApiToken } from '../../lib/api';
import { getSession } from '../../lib/session';
import { useDrugStats } from '../../hooks/clinical';
import { useDrugs } from './hooks';

type DrugRow = {
  id: string;
  name: string;
  generic: string;
  strength: string;
  form: string;
  manufacturer: string;
  priceBdt?: number | null;
  drugClass?: string | null;
  organizationId?: string | null;
};

export default function BackendDrugsPage() {
  const t = usePortalT();
  const isPlatform = getSession()?.user?.orgSlug === 'connected-care-platform';
  const fileRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState('');
  const { data: drugs = [], isLoading } = useDrugs(q);
  const { data: stats } = useDrugStats();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editDrug, setEditDrug] = useState<DrugRow | null>(null);
  const [form, setForm] = useState({ name: '', generic: '', strength: '', form: 'Tab', manufacturer: '', priceBdt: 0, drugClass: '' });

  const importCsv = useMutation({
    mutationFn: async (file: File) => {
      const body = new FormData();
      body.append('file', file);
      const token = getApiToken();
      const res = await fetch('/api/v1/platform/drugs/import', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error((err as { error?: { message?: string } }).error?.message ?? 'Import failed');
      }
      return res.json() as Promise<{ parsed: number; imported: number; skipped: number; errors: string[] }>;
    },
    onSuccess: (res) => {
      showToast(`Imported ${res.imported} of ${res.parsed} rows`);
      void qc.invalidateQueries({ queryKey: ['backend-drugs'] });
      void qc.invalidateQueries({ queryKey: ['drug-stats'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Import failed'),
  });

  const create = async () => {
    try {
      await apiFetch('/admin/drugs', { method: 'POST', body: JSON.stringify(form) });
      qc.invalidateQueries({ queryKey: ['backend-drugs'] });
      qc.invalidateQueries({ queryKey: ['drug-stats'] });
      setShowForm(false);
      showToast('Drug added to org formulary');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed');
    }
  };

  const saveEdit = async () => {
    if (!editDrug) return;
    try {
      const path = editDrug.organizationId ? `/admin/drugs/${editDrug.id}` : `/platform/drugs/${editDrug.id}`;
      const payload = editDrug.organizationId
        ? form
        : { ...form, drugClass: form.drugClass || undefined };
      await apiFetch(path, { method: 'PATCH', body: JSON.stringify(payload) });
      qc.invalidateQueries({ queryKey: ['backend-drugs'] });
      setEditDrug(null);
      showToast('Drug updated');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed');
    }
  };

  const remove = async (d: DrugRow) => {
    if (!d.organizationId) {
      showToast('Global catalog entries cannot be deleted');
      return;
    }
    if (!confirm(`Delete ${d.name} from org formulary?`)) return;
    try {
      await apiFetch(`/admin/drugs/${d.id}`, { method: 'DELETE' });
      qc.invalidateQueries({ queryKey: ['backend-drugs'] });
      showToast('Drug removed');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed');
    }
  };

  const openEdit = (d: DrugRow) => {
    setEditDrug(d);
    setForm({
      name: d.name,
      generic: d.generic,
      strength: d.strength,
      form: d.form,
      manufacturer: d.manufacturer,
      priceBdt: d.priceBdt ?? 0,
      drugClass: d.drugClass ?? '',
    });
  };

  return (
    <BackendPortal activePage="drugs" title={t('drugs.title', 'Medicine catalog')}>
      <PageHeader
        title={t('drugs.title', 'Medicine catalog')}
        subtitle={t('drugs.subtitle', 'Bangladesh national formulary (Kaggle/medex) + org-specific additions')}
        actions={
          <>
            {isPlatform && (
              <>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".csv,text/csv"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) importCsv.mutate(file);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  disabled={importCsv.isPending}
                  onClick={() => fileRef.current?.click()}
                >
                  {importCsv.isPending ? t('drugs.importing', 'Importing…') : t('drugs.importCsv', 'Import CSV')}
                </button>
              </>
            )}
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowForm((v) => !v)}>
              {showForm ? t('common.cancel', 'Cancel') : t('drugs.addOrgDrug', 'Add org drug')}
            </button>
          </>
        }
      />

      {stats && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 16 }}>
          <div style={{ padding: 16 }}>
            <Card>
              <div className="muted" style={{ fontSize: 12 }}>{t('drugs.globalCatalog', 'Global catalog')}</div>
              <div style={{ fontSize: 24, fontWeight: 700 }}>{stats.globalCatalog.toLocaleString()}</div>
            </Card>
          </div>
          <div style={{ padding: 16 }}>
            <Card>
              <div className="muted" style={{ fontSize: 12 }}>{t('drugs.orgFormulary', 'Org formulary')}</div>
              <div style={{ fontSize: 24, fontWeight: 700 }}>{stats.orgFormulary}</div>
            </Card>
          </div>
          <div style={{ padding: 16 }}>
            <Card>
              <div className="muted" style={{ fontSize: 12 }}>{t('drugs.manufacturers', 'Manufacturers')}</div>
              <div style={{ fontSize: 24, fontWeight: 700 }}>{stats.manufacturerCount}</div>
            </Card>
          </div>
        </div>
      )}

      {isPlatform && (
        <div style={{ marginBottom: 16 }}>
          <Card>
            <div className="card-h"><h3>{t('drugs.bulkImport', 'Bulk import')}</h3></div>
            <div style={{ padding: 20, fontSize: 13 }}>
              <p className="muted" style={{ marginTop: 0 }}>
                {t('drugs.bulkImportHint', 'Upload medex/Kaggle CSV (medicine.csv) or a custom file with columns: name, generic, strength, form, manufacturer, price, drug class.')}
              </p>
              <p className="muted" style={{ marginBottom: 0 }}>
                Duplicate brand IDs are skipped. For the full 21k dataset, use <code>npm run db:import-medicines</code> locally.
              </p>
            </div>
          </Card>
        </div>
      )}

      <input
        className="input bigsearch"
        placeholder="Search brand, generic, manufacturer, or class…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        style={{ marginBottom: 16, width: '100%' }}
      />

      {showForm && (
        <div style={{ marginBottom: 16 }}>
          <Card>
            <div className="card-h"><h3>New org drug</h3></div>
            <div style={{ padding: 20, display: 'grid', gap: 12, gridTemplateColumns: '1fr 1fr' }}>
              <input className="input" placeholder="Brand name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <input className="input" placeholder="Generic" value={form.generic} onChange={(e) => setForm({ ...form, generic: e.target.value })} />
              <input className="input" placeholder="Strength" value={form.strength} onChange={(e) => setForm({ ...form, strength: e.target.value })} />
              <input className="input" placeholder="Form" value={form.form} onChange={(e) => setForm({ ...form, form: e.target.value })} />
              <input className="input" placeholder="Manufacturer" value={form.manufacturer} onChange={(e) => setForm({ ...form, manufacturer: e.target.value })} />
              <input className="input" type="number" placeholder="Price BDT" value={form.priceBdt} onChange={(e) => setForm({ ...form, priceBdt: Number(e.target.value) })} />
              <button type="button" className="btn btn-primary" onClick={create}>Add to formulary</button>
            </div>
          </Card>
        </div>
      )}

      <Card>
        <div className="card-h"><h3>{t('drugs.searchResults', 'Search results')}</h3></div>
        {isLoading ? (
          <p style={{ padding: 20 }}>Loading…</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr><th>Brand</th><th>Generic</th><th>Strength</th><th>Form</th><th>Manufacturer</th><th>Class</th><th>Price</th><th></th></tr>
              </thead>
              <tbody>
                {(drugs as DrugRow[]).map((d) => (
                  <tr key={d.id}>
                    <td><strong>{d.name}</strong></td>
                    <td>{d.generic}</td>
                    <td>{d.strength}</td>
                    <td>{d.form}</td>
                    <td>{d.manufacturer}</td>
                    <td>{d.drugClass ?? '—'}</td>
                    <td>{d.priceBdt != null ? `৳${d.priceBdt}` : '—'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {(d.organizationId || isPlatform) && (
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEdit(d)}>Edit</button>
                      )}
                      {d.organizationId && (
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => void remove(d)}>Delete</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {editDrug && (
        <div className="modal-overlay" role="presentation" onClick={() => setEditDrug(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Edit drug — {editDrug.name}</h3>
            <div className="auth-field"><label>Brand</label><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="auth-field"><label>Generic</label><input className="input" value={form.generic} onChange={(e) => setForm({ ...form, generic: e.target.value })} /></div>
            <div className="auth-field"><label>Strength</label><input className="input" value={form.strength} onChange={(e) => setForm({ ...form, strength: e.target.value })} /></div>
            {!editDrug.organizationId && (
              <div className="auth-field"><label>Drug class</label><input className="input" value={form.drugClass} onChange={(e) => setForm({ ...form, drugClass: e.target.value })} /></div>
            )}
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setEditDrug(null)}>Cancel</button>
              <button type="button" className="btn btn-primary" onClick={() => void saveEdit()}>Save</button>
            </div>
          </div>
        </div>
      )}
    </BackendPortal>
  );
}
