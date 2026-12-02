import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { LabPortal } from '../../layouts/LabPortal';
import { OrgPortal } from '../../layouts/OrgPortal';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';
import { useMyPermissions } from '../../hooks/roles';

type LabTestItem = {
  id: string;
  code: string;
  name: string;
  department: string | null;
  specimenType: string | null;
  unit: string | null;
  refText: string | null;
  priceBdt: number;
  isPanel: boolean;
};

/**
 * Laboratory test catalogue (`/lab/tests`), linked from the bench menu.
 * Lists all active tests and panels and lets administrators add new tests.
 */
export default function LabTestsPage({ portal = 'lab' }: { portal?: 'lab' | 'org' }) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { can } = useMyPermissions();
  const canAdmin = can('labtest:administer');

  const [query, setQuery] = useState('');
  const [form, setForm] = useState({
    code: '',
    name: '',
    department: '',
    specimenType: '',
    unit: '',
    refText: '',
    priceBdt: '',
  });

  const tests = useQuery({
    queryKey: ['lab-tests'],
    queryFn: () => apiFetch<LabTestItem[]>('/lab/tests'),
  });

  const create = useMutation({
    mutationFn: () =>
      apiFetch<LabTestItem>('/lab/tests', {
        method: 'POST',
        body: JSON.stringify({
          code: form.code.trim().toUpperCase(),
          name: form.name.trim(),
          department: form.department.trim() || undefined,
          specimenType: form.specimenType.trim() || undefined,
          unit: form.unit.trim() || undefined,
          refText: form.refText.trim() || undefined,
          priceBdt: Number(form.priceBdt || 0),
        }),
      }),
    onSuccess: (created) => {
      setForm({ code: '', name: '', department: '', specimenType: '', unit: '', refText: '', priceBdt: '' });
      void qc.invalidateQueries({ queryKey: ['lab-tests'] });
      showToast(`${created.name} (${created.code}) added to catalogue`);
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not add test'),
  });

  const all = tests.data ?? [];
  const q = query.trim().toLowerCase();
  const shown = q
    ? all.filter((t) => `${t.code} ${t.name} ${t.department ?? ''} ${t.specimenType ?? ''}`.toLowerCase().includes(q))
    : all;
  const ready = form.code.trim().length > 0 && form.name.trim().length > 0 && Number.isFinite(Number(form.priceBdt || 0));
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const body = (
    <>
      <PageHeader
        title="Test catalogue"
        subtitle={`${all.length} test${all.length === 1 ? '' : 's'} and panel${all.length === 1 ? '' : 's'}`}
        actions={
          <input
            className="input"
            placeholder="Search by code, name or department…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search lab tests"
          />
        }
      />

      <PageState loading={tests.isLoading} error={tests.error} onRetry={() => tests.refetch()}>
        <Card>
          <div className="cc-table-wrap">
            <table className="cc-table responsive">
              <caption className="cc-sr-only">Laboratory test catalogue</caption>
              <thead>
                <tr>
                  <th scope="col">Code</th>
                  <th scope="col">Name</th>
                  <th scope="col">Department</th>
                  <th scope="col">Specimen</th>
                  <th scope="col">Unit / Ref</th>
                  <th scope="col">Price (BDT)</th>
                </tr>
              </thead>
              <tbody>
                {shown.length === 0 && (
                  <tr>
                    <td colSpan={6}>
                      <p className="qrow-empty">{q ? 'No tests match that search.' : 'No tests configured yet.'}</p>
                    </td>
                  </tr>
                )}
                {shown.map((t) => (
                  <tr key={t.id}>
                    <td data-label="Code">
                      <strong>{t.code}</strong>
                      {t.isPanel && (
                        <>
                          {' '}
                          <Badge variant="blue">Panel</Badge>
                        </>
                      )}
                    </td>
                    <td data-label="Name">{t.name}</td>
                    <td data-label="Department">{t.department ?? <span className="muted">—</span>}</td>
                    <td data-label="Specimen">{t.specimenType ?? <span className="muted">—</span>}</td>
                    <td data-label="Unit / Ref">
                      {[t.unit, t.refText].filter(Boolean).join(' · ') || <span className="muted">—</span>}
                    </td>
                    <td data-label="Price (BDT)" className="num">
                      ৳{t.priceBdt}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        {canAdmin && (
          <Card>
            <div className="card-h">
              <h3>Add a test</h3>
            </div>
            <form
              className="lab-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (ready) create.mutate();
              }}
            >
              <label className="field">
                <span>Code</span>
                <input className="input" value={form.code} maxLength={24} onChange={set('code')} placeholder="e.g. HB" />
              </label>
              <label className="field">
                <span>Name</span>
                <input className="input" value={form.name} maxLength={120} onChange={set('name')} placeholder="e.g. Haemoglobin" />
              </label>
              <label className="field">
                <span>Department</span>
                <input className="input" value={form.department} maxLength={60} onChange={set('department')} placeholder="Haematology" />
              </label>
              <label className="field">
                <span>Specimen</span>
                <input className="input" value={form.specimenType} maxLength={60} onChange={set('specimenType')} placeholder="EDTA blood" />
              </label>
              <label className="field">
                <span>Unit</span>
                <input className="input" value={form.unit} maxLength={30} onChange={set('unit')} placeholder="g/dL" />
              </label>
              <label className="field">
                <span>Reference range</span>
                <input className="input" value={form.refText} maxLength={80} onChange={set('refText')} placeholder="12.0 - 16.0" />
              </label>
              <label className="field">
                <span>Price (BDT)</span>
                <input className="input" inputMode="numeric" value={form.priceBdt} onChange={set('priceBdt')} placeholder="400" />
              </label>
              <button type="submit" className="btn btn-primary" disabled={!ready || create.isPending}>
                Add test
              </button>
            </form>
          </Card>
        )}
      </PageState>
    </>
  );

  if (portal === 'org') {
    return (
      <OrgPortal activePage="catalogue" title="Lab test catalogue">
        {body}
      </OrgPortal>
    );
  }
  return (
    <LabPortal activePage="catalogue" title="Test catalogue" breadcrumb="Test catalogue">
      {body}
    </LabPortal>
  );
}
