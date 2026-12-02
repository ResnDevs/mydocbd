import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { OrgPortal } from '../../layouts/OrgPortal';
import { InitialDiagnosisField, resolveInitialDiagnosis } from '../../components/InitialDiagnosisField';
import { BLOOD_GROUPS } from '../../lib/constants';
import { useCreatePatient, usePatients, useQueueActions } from '../../hooks/clinical';
import { apiFetch } from '../../lib/api';

type Resembles = { id: string; name: string; age: number; sex: string; phone: string; reason: string };
type ChamberRow = { id: string; name: string; city: string };

/** Reception & patient registration inside the Hospital Portal. */
export default function OrgReceptionPage() {
  const { showToast } = useToast();
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<'search' | 'new'>('search');
  const [chamberId, setChamberId] = useState('');
  const [form, setForm] = useState({ name: '', phone: '', age: '', sex: 'M', blood: 'B+' });
  const [pendingCheckIn, setPendingCheckIn] = useState<{ patientId: string; name: string } | null>(null);
  const [diagnosis, setDiagnosis] = useState('');
  const [diagnosisOther, setDiagnosisOther] = useState('');
  const [resembles, setResembles] = useState<Resembles[] | null>(null);
  const [checking, setChecking] = useState(false);

  const chambers = useQuery({
    queryKey: ['chambers'],
    queryFn: () => apiFetch<ChamberRow[]>('/chambers'),
  });
  const activeChamberId = chamberId || chambers.data?.[0]?.id || '';

  const { data: matchData, isLoading } = usePatients(query, { enabled: query.length > 2 });
  const matches = matchData?.items ?? [];
  const { checkIn } = useQueueActions(activeChamberId || undefined);
  const createPatient = useCreatePatient();

  const edit = (patch: Partial<typeof form>) => {
    setForm({ ...form, ...patch });
    setResembles(null);
  };

  const runCheckIn = (patientId: string, name: string) => {
    if (!activeChamberId) {
      showToast('Select a chamber first');
      return;
    }
    const initialDiagnosis = resolveInitialDiagnosis(diagnosis, diagnosisOther);
    if (!initialDiagnosis) {
      setPendingCheckIn({ patientId, name });
      return;
    }
    checkIn.mutate(
      { patientId, initialDiagnosis },
      {
        onSuccess: (result) => {
          showToast(`Checked in ${name} — token ${(result as { token?: string })?.token ?? 'assigned'}`);
          setPendingCheckIn(null);
          setDiagnosis('');
          setDiagnosisOther('');
        },
        onError: (e) => showToast(e instanceof Error ? e.message : `Could not check in ${name}`),
      },
    );
  };

  const handleRegister = async (anyway = false) => {
    if (!form.name || !form.phone || !form.age) {
      showToast('Please fill name, phone, and age');
      return;
    }
    if (!anyway) {
      setChecking(true);
      try {
        const q = new URLSearchParams({ name: form.name, phone: form.phone, sex: form.sex, age: form.age });
        const found = (await apiFetch<{ matches: Resembles[] }>(`/patients/similar?${q.toString()}`)).matches;
        if (found.length > 0) {
          setResembles(found);
          return;
        }
      } catch {
        /* register without the check */
      } finally {
        setChecking(false);
      }
    }
    try {
      const patient = await createPatient.mutateAsync({
        name: form.name,
        age: Number(form.age),
        sex: form.sex,
        blood: form.blood,
        phone: form.phone,
      });
      if (activeChamberId) {
        runCheckIn(patient.id, patient.name);
      } else {
        showToast(`Registered ${patient.name} (${patient.id})`);
      }
      setForm({ name: '', phone: '', age: '', sex: 'M', blood: 'B+' });
      setResembles(null);
      setMode('search');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not register patient');
    }
  };

  return (
    <OrgPortal activePage="register" title="Reception & registration">
      <PageHeader
        title="Reception & registration"
        subtitle="Search existing patients, register walk-ins and check in to a doctor's queue"
        actions={
          (chambers.data?.length ?? 0) > 0 ? (
            <select
              className="input"
              style={{ width: 220 }}
              aria-label="Chamber for queue check-in"
              value={activeChamberId}
              onChange={(e) => setChamberId(e.target.value)}
            >
              {(chambers.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.city}
                </option>
              ))}
            </select>
          ) : null
        }
      />

      <div className="seg" style={{ marginBottom: 18 }}>
        <button type="button" className={`seg-btn${mode === 'search' ? ' active' : ''}`} onClick={() => setMode('search')}>
          Search &amp; check in
        </button>
        <button type="button" className={`seg-btn${mode === 'new' ? ' active' : ''}`} onClick={() => setMode('new')}>
          New patient
        </button>
      </div>

      {pendingCheckIn && (
        <div style={{ marginBottom: 18 }}>
          <Card>
            <div style={{ padding: 20 }}>
              <h3 style={{ margin: '0 0 12px' }}>Initial diagnosis for {pendingCheckIn.name}</h3>
              <InitialDiagnosisField
                value={diagnosis}
                onChange={setDiagnosis}
                otherValue={diagnosisOther}
                onOtherChange={setDiagnosisOther}
                required
              />
              <div style={{ display: 'flex', gap: 10 }}>
                <button type="button" className="btn btn-ghost" onClick={() => setPendingCheckIn(null)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!resolveInitialDiagnosis(diagnosis, diagnosisOther) || checkIn.isPending}
                  onClick={() => runCheckIn(pendingCheckIn.patientId, pendingCheckIn.name)}
                >
                  Check in to queue
                </button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {mode === 'search' ? (
        <Card>
          <div style={{ padding: 20 }}>
            <input
              className="input"
              placeholder="Name, phone, or patient ID…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              style={{ width: '100%', marginBottom: 16 }}
            />
            {isLoading && query.length > 2 && <p className="muted">Searching…</p>}
            {matches.map((p) => (
              <div key={p.id} className="qrow">
                <div className="avatar-init" style={{ width: 42, height: 42, background: 'linear-gradient(135deg,#8CB9F3,#252B60)' }}>
                  {p.init}
                </div>
                <div style={{ flex: 1 }}>
                  <div className="nm">{p.name}</div>
                  <div className="meta">
                    {p.phone} · {p.age}y
                  </div>
                </div>
                <Badge variant="blue">{p.id}</Badge>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={checkIn.isPending || !activeChamberId}
                  onClick={() => runCheckIn(p.id, p.name)}
                >
                  Check in
                </button>
              </div>
            ))}
            {query.length > 2 && !isLoading && matches.length === 0 && (
              <p className="muted">
                No match —{' '}
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMode('new')}>
                  create new record
                </button>
              </p>
            )}
          </div>
        </Card>
      ) : (
        <Card>
          <div style={{ padding: 20, display: 'grid', gap: 12 }}>
            <input className="input" placeholder="Full name" value={form.name} onChange={(e) => edit({ name: e.target.value })} />
            <input className="input" placeholder="Phone 01XXXXXXXXX" value={form.phone} onChange={(e) => edit({ phone: e.target.value })} />
            <div className="grid-2" style={{ gap: 12 }}>
              <input className="input" type="number" placeholder="Age" value={form.age} onChange={(e) => edit({ age: e.target.value })} />
              <select className="input" value={form.sex} onChange={(e) => edit({ sex: e.target.value })}>
                <option value="M">Male</option>
                <option value="F">Female</option>
              </select>
            </div>
            <select className="input" value={form.blood} onChange={(e) => setForm({ ...form, blood: e.target.value })}>
              {BLOOD_GROUPS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            {resembles ? (
              <div className="rr-warn" style={{ display: 'grid', gap: 8 }}>
                <strong>
                  {resembles.length === 1 ? 'This may already be a patient here' : `This may be one of ${resembles.length} patients already here`}
                </strong>
                {resembles.map((m) => (
                  <div key={m.id} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span>
                      {m.name}, {m.age}
                      {m.sex} · {m.phone} · {m.id} <span className="muted">— {m.reason}</span>
                    </span>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={checkIn.isPending || !activeChamberId}
                      onClick={() => {
                        setResembles(null);
                        setMode('search');
                        runCheckIn(m.id, m.name);
                      }}
                    >
                      Check in this patient
                    </button>
                  </div>
                ))}
                <div>
                  <button type="button" className="btn btn-ghost btn-sm" disabled={createPatient.isPending} onClick={() => void handleRegister(true)}>
                    None of these — register as new
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" className="btn btn-primary" disabled={checking || createPatient.isPending} onClick={() => void handleRegister()}>
                Register &amp; check in
              </button>
            )}
          </div>
        </Card>
      )}
    </OrgPortal>
  );
}
