import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BedDouble, Brush, Ban, UserPlus } from 'lucide-react';
import { Badge, Card, KpiTile, PageHeader, useToast } from '@connected-care/ui';
import { HospitalFrame } from '../../layouts/HospitalFrame';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';
import { AdmitDialog } from './AdmitDialog';

interface WardRow {
  id: string; name: string; kind: string; floor: string | null; department: string | null;
  beds: number; occupied: number; free: number; occupancyPct: number;
}
interface Overview {
  kpis: Array<{ label: string; value: string }>;
  admitted: number; departments: number; cleaning: number; blocked: number;
  wards: WardRow[];
}
interface BedRow {
  id: string; label: string; status: string; dailyRateBdt: number; notes: string | null;
  ward: string; wardKind: string;
  patient: string | null; patientId: string | null; admissionId: string | null; admittedAt: string | null;
}

const STATUS_TONE: Record<string, 'success' | 'orange' | 'danger' | 'muted'> = {
  free: 'success',
  occupied: 'orange',
  cleaning: 'muted',
  blocked: 'danger',
};

/**
 * The bed board — the one screen a duty manager keeps open.
 *
 * Beds are shown as a grid per ward rather than a table, because the question
 * being asked is spatial ("is there anything free in the ICU?") and a table
 * makes you read instead of look.
 */
export default function BedBoardPage() {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [ward, setWard] = useState<string>('all');
  const [admitBed, setAdmitBed] = useState<BedRow | null>(null);

  const overview = useQuery<Overview>({
    queryKey: ['hospital-overview'],
    queryFn: () => apiFetch('/org/hospital/overview'),
  });
  const beds = useQuery<BedRow[]>({
    queryKey: ['hospital-beds', ward],
    queryFn: () => apiFetch(`/org/hospital/beds${ward === 'all' ? '' : `?wardId=${ward}`}`),
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['hospital-overview'] });
    void qc.invalidateQueries({ queryKey: ['hospital-beds'] });
    void qc.invalidateQueries({ queryKey: ['hospital-admissions'] });
  };

  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/org/hospital/beds/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => { refresh(); showToast('Bed updated'); },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not update that bed'),
  });

  const discharge = useMutation({
    mutationFn: (admissionId: string) =>
      apiFetch(`/org/hospital/admissions/${admissionId}/discharge`, { method: 'POST', body: JSON.stringify({}) }),
    onSuccess: () => { refresh(); showToast('Discharged — bed sent for cleaning'); },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not discharge'),
  });

  const grouped = (beds.data ?? []).reduce<Record<string, BedRow[]>>((acc, b) => {
    (acc[b.ward] ??= []).push(b);
    return acc;
  }, {});

  return (
    <HospitalFrame activePage="hospital" title="Bed board">
      <PageState loading={overview.isLoading} error={overview.error} onRetry={() => overview.refetch()}>
        {overview.data && (
          <>
            <PageHeader
              title="Bed board"
              subtitle={`${overview.data.admitted} patient${overview.data.admitted === 1 ? '' : 's'} admitted across ${overview.data.wards.length} ward${overview.data.wards.length === 1 ? '' : 's'}`}
            />

            <div className="grid-4">
              {overview.data.kpis.map((k) => (
                <KpiTile
                  key={k.label}
                  value={k.value}
                  label={k.label}
                  icon={<BedDouble size={20} />}
                  iconBg="var(--tint-primary)"
                  iconColor="var(--color-primary)"
                />
              ))}
            </div>

            {overview.data.wards.length === 0 ? (
              <Card>
                <div className="card-h"><h3>No wards yet</h3></div>
                <p className="qrow-empty">
                  Add a department, a ward and some beds under Wards &amp; beds, and the board fills in.
                </p>
              </Card>
            ) : (
              <>
                <div className="chip-row" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '12px 0' }}>
                  <button type="button" className={`btn ${ward === 'all' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setWard('all')}>
                    All wards
                  </button>
                  {overview.data.wards.map((w) => (
                    <button key={w.id} type="button" className={`btn ${ward === w.id ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setWard(w.id)}>
                      {w.name} <span className="muted">{w.occupied}/{w.beds}</span>
                    </button>
                  ))}
                </div>

                <PageState loading={beds.isLoading} error={beds.error} onRetry={() => beds.refetch()}>
                  {Object.entries(grouped).map(([wardName, rows]) => (
                    <Card key={wardName}>
                      <div className="card-h">
                        <h3>{wardName}</h3>
                        <Badge variant="orange">{rows.filter((r) => r.status === 'occupied').length} of {rows.length} occupied</Badge>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 12, padding: 16 }}>
                        {rows.map((b) => (
                          <div key={b.id} className="bed-tile" style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-card)', padding: 12 }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                              <strong>{b.label}</strong>
                              <Badge variant={STATUS_TONE[b.status] ?? 'muted'}>{b.status}</Badge>
                            </div>
                            {b.patient ? (
                              <p style={{ margin: '6px 0 0' }}>{b.patient}</p>
                            ) : (
                              <p className="muted" style={{ margin: '6px 0 0' }}>
                                {b.dailyRateBdt ? `৳${b.dailyRateBdt}/day` : 'No tariff set'}
                              </p>
                            )}
                            <div style={{ display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
                              {b.status === 'free' && (
                                <button type="button" className="btn btn-primary btn-sm" onClick={() => setAdmitBed(b)}>
                                  <UserPlus size={14} aria-hidden /> Admit
                                </button>
                              )}
                              {b.status === 'occupied' && b.admissionId && (
                                <button
                                  type="button"
                                  className="btn btn-soft btn-sm"
                                  onClick={() => {
                                    if (window.confirm(`Discharge ${b.patient}?\n\nThe bed goes to cleaning, not straight back to free.`)) {
                                      discharge.mutate(b.admissionId as string);
                                    }
                                  }}
                                >
                                  Discharge
                                </button>
                              )}
                              {b.status === 'cleaning' && (
                                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStatus.mutate({ id: b.id, status: 'free' })}>
                                  <Brush size={14} aria-hidden /> Mark clean
                                </button>
                              )}
                              {b.status !== 'occupied' && b.status !== 'blocked' && (
                                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStatus.mutate({ id: b.id, status: 'blocked' })}>
                                  <Ban size={14} aria-hidden /> Block
                                </button>
                              )}
                              {b.status === 'blocked' && (
                                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStatus.mutate({ id: b.id, status: 'free' })}>
                                  Unblock
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </Card>
                  ))}
                </PageState>
              </>
            )}
          </>
        )}
      </PageState>

      {admitBed && (
        <AdmitDialog
          bed={{ id: admitBed.id, label: admitBed.label, ward: admitBed.ward }}
          onClose={() => setAdmitBed(null)}
          onAdmitted={() => { setAdmitBed(null); refresh(); }}
        />
      )}
    </HospitalFrame>
  );
}
