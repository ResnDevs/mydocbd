import { useEffect, useState } from 'react';
import { Sheet } from './Sheet';
import { patientFetch, openAuthenticatedFile } from '@/lib/api';

type Vital = { id: string; bp: string | null; pulse: number | null; weight: number | null; glucose: number | null; recordedAt: string };
type Reminder = { id: string; medicineName: string; dosage: string | null; times: string[]; active: boolean; takenTodaySlots: string[] };
type Refill = { id: string; note: string | null; status: string; createdAt: string };
type RxItem = { id: string; dx?: string | null; issuedAt: string | null; doctor?: string | null };
type MedItem = { id: string; name: string; strength?: string | null };
type Report = { id: string; type: string; labSource: string | null; createdAt: string; url: string };

type LabOrder = { id: string; tests: string[]; status: string; homeCollection: boolean; createdAt: string };
type VaxItem = { id: string; childName: string; vaccine: string; dueAt: string; givenAt: string | null; status: string };

type Tab = 'vitals' | 'reminders' | 'refill' | 'reports' | 'labs' | 'vaccines';

const LAB_CHIPS = ['CBC', 'RBS / FBS', 'HbA1c', 'Lipid profile', 'LFT', 'RFT / Creatinine', 'Urine R/E', 'TSH', 'ECG', 'Chest X-Ray'];

/** Adult reference ranges → returns 'high' | 'low' | null for a value. */
function rangeFlag(metric: 'sys' | 'dia' | 'pulse' | 'glucose', v: number): 'high' | 'low' | null {
  const R = { sys: [90, 140], dia: [60, 90], pulse: [60, 100], glucose: [3.9, 7.0] }[metric];
  if (v >= R[1]) return 'high';
  if (v < R[0]) return 'low';
  return null;
}

/** Tiny inline trend line for a series of readings (oldest→newest). */
function Sparkline({ label, unit, values, color, flag }: { label: string; unit: string; values: number[]; color: string; flag?: 'high' | 'low' | null }) {
  if (values.length < 2) return null;
  const w = 240;
  const h = 40;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - 4 - ((v - min) / span) * (h - 8);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const last = values[values.length - 1];
  const trend = last - values[0];
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 0' }}>
      <div style={{ width: 78, fontSize: 12 }}>
        <div style={{ fontWeight: 600 }}>{label}</div>
        <div className="muted">
          <span style={{ color: flag ? '#c0392b' : undefined, fontWeight: flag ? 700 : undefined }}>
            {last}
            {unit}
          </span>{' '}
          {flag && <span style={{ color: '#c0392b', fontWeight: 700 }}>{flag === 'high' ? '⚠ high' : '⚠ low'}</span>}
          {!flag && trend !== 0 && <span style={{ color: trend > 0 ? '#c0392b' : '#2e7d52' }}>{trend > 0 ? '▲' : '▼'}</span>}
        </div>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ flex: 1, height: 40 }} preserveAspectRatio="none">
        <polyline points={pts} fill="none" stroke={flag ? '#c0392b' : color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

type LabReport = {
  orderId: string;
  tests: string[];
  releasedAt: string;
  corrected: boolean;
  results: Array<{ analyte: string; value: string; unit: string | null; refText: string | null; abnormal: 'low' | 'high' | 'critical' | null; note: string | null }>;
};

export function HealthSheet({ open, onClose, viewport = false }: { open: boolean; onClose: () => void; viewport?: boolean }) {
  const [tab, setTab] = useState<Tab>('vitals');
  const [vitals, setVitals] = useState<Vital[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [refills, setRefills] = useState<Refill[]>([]);
  const [rxList, setRxList] = useState<RxItem[]>([]);
  const [selectedRx, setSelectedRx] = useState('');
  const [meds, setMeds] = useState<MedItem[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [labOrders, setLabOrders] = useState<LabOrder[]>([]);
  const [labReports, setLabReports] = useState<LabReport[]>([]);
  const [labSelected, setLabSelected] = useState<string[]>([]);
  const [labHome, setLabHome] = useState(false);
  const [labNote, setLabNote] = useState('');
  const [vaxItems, setVaxItems] = useState<VaxItem[]>([]);
  const [childName, setChildName] = useState('');
  const [childDob, setChildDob] = useState('');
  const [critWarn, setCritWarn] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const [v, setV] = useState({ bp: '', pulse: '', weight: '', glucose: '' });
  const [r, setR] = useState({ medicineName: '', dosage: '', times: '08:00,20:00' });
  const [refillNote, setRefillNote] = useState('');

  const load = () => {
    void patientFetch<Vital[]>('/me/vitals').then(setVitals).catch(() => setVitals([]));
    void patientFetch<Reminder[]>('/me/reminders').then(setReminders).catch(() => setReminders([]));
    void patientFetch<Refill[]>('/me/refills').then(setRefills).catch(() => setRefills([]));
    void patientFetch<RxItem[]>('/me/prescriptions').then(setRxList).catch(() => setRxList([]));
    void patientFetch<MedItem[]>('/me/medicines').then(setMeds).catch(() => setMeds([]));
    void patientFetch<Report[]>('/me/reports').then(setReports).catch(() => setReports([]));
    void patientFetch<{ items: LabOrder[] }>('/me/lab-orders')
      .then((res) => setLabOrders(res.items ?? []))
      .catch(() => setLabOrders([]));
    // Reports the laboratory has released. Until release this list is empty for an order, whatever its status says.
    void patientFetch<{ reports: LabReport[] }>('/me/lab-results')
      .then((res) => setLabReports(res.reports ?? []))
      .catch(() => setLabReports([]));
    void patientFetch<{ items: VaxItem[] }>('/me/vaccinations')
      .then((res) => setVaxItems(res.items ?? []))
      .catch(() => setVaxItems([]));
  };
  useEffect(() => {
    if (open) load();
  }, [open]);

  const flash = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg(''), 2200);
  };

  const saveVital = async () => {
    const body: Record<string, unknown> = {};
    if (v.bp.trim()) body.bp = v.bp.trim();
    if (v.pulse) body.pulse = Number(v.pulse);
    if (v.weight) body.weight = Number(v.weight);
    if (v.glucose) body.glucose = Number(v.glucose);
    if (Object.keys(body).length === 0) return flash('Enter at least one reading');
    setBusy(true);
    try {
      const res = await patientFetch<{ critical?: string }>('/me/vitals', { method: 'POST', body: JSON.stringify(body) });
      setV({ bp: '', pulse: '', weight: '', glucose: '' });
      load();
      setCritWarn(res?.critical ?? null);
      flash(res?.critical ? 'Saved — please read the alert' : 'Saved');
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy(false);
    }
  };

  const addReminder = async () => {
    const times = r.times.split(',').map((t) => t.trim()).filter((t) => /^\d{2}:\d{2}$/.test(t));
    if (!r.medicineName.trim() || times.length === 0) return flash('Name + at least one HH:MM time');
    setBusy(true);
    try {
      await patientFetch('/me/reminders', {
        method: 'POST',
        body: JSON.stringify({ medicineName: r.medicineName.trim(), dosage: r.dosage.trim() || undefined, times }),
      });
      setR({ medicineName: '', dosage: '', times: '08:00,20:00' });
      load();
      flash('Reminder added');
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy(false);
    }
  };

  const markTaken = async (id: string, slot: string) => {
    try {
      await patientFetch(`/me/reminders/${id}/taken`, { method: 'POST', body: JSON.stringify({ scheduled: slot }) });
      load();
    } catch {
      flash('Failed');
    }
  };

  const removeReminder = async (id: string) => {
    try {
      await patientFetch(`/me/reminders/${id}`, { method: 'DELETE' });
      load();
    } catch {
      flash('Failed');
    }
  };

  const requestRefill = async () => {
    setBusy(true);
    try {
      await patientFetch('/me/refills', {
        method: 'POST',
        body: JSON.stringify({ note: refillNote.trim() || undefined, prescriptionId: selectedRx || undefined }),
      });
      setRefillNote('');
      setSelectedRx('');
      load();
      flash('Refill requested');
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy(false);
    }
  };

  const requestLab = async () => {
    if (labSelected.length === 0) return flash('Select at least one test');
    setBusy(true);
    try {
      await patientFetch('/me/lab-orders', {
        method: 'POST',
        body: JSON.stringify({ tests: labSelected, homeCollection: labHome, note: labNote.trim() || undefined }),
      });
      setLabSelected([]);
      setLabNote('');
      setLabHome(false);
      load();
      flash('Lab order requested');
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy(false);
    }
  };

  const createVaxSchedule = async () => {
    if (!childName.trim() || !childDob) return flash('Child name and DOB required');
    setBusy(true);
    try {
      await patientFetch('/me/vaccinations/schedule', {
        method: 'POST',
        body: JSON.stringify({ childName: childName.trim(), childDob }),
      });
      setChildName('');
      setChildDob('');
      load();
      flash('EPI schedule created');
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy(false);
    }
  };

  const markVax = async (id: string) => {
    setBusy(true);
    try {
      await patientFetch(`/vaccinations/${id}`, { method: 'PATCH', body: JSON.stringify({ given: true }) });
      load();
      flash('Marked given');
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Health tools" viewport={viewport}>
      <div className="sheet-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {(['vitals', 'reminders', 'refill', 'reports', 'labs', 'vaccines'] as Tab[]).map((tb) => (
            <button key={tb} type="button" className={`chip${tab === tb ? ' active' : ''}`} onClick={() => setTab(tb)} style={{ textTransform: 'capitalize' }}>
              {tb}
            </button>
          ))}
        </div>
        {msg && <div style={{ fontSize: 13, color: 'var(--color-primary)', fontWeight: 600 }}>{msg}</div>}

        {tab === 'vitals' && (
          <>
            {critWarn && (
              <div
                role="alert"
                style={{ background: '#fdecea', border: '1px solid #c0392b', color: '#922b21', borderRadius: 10, padding: '10px 12px', fontSize: 13 }}
              >
                <strong>⚠ Reading needs attention: {critWarn}.</strong> Your clinic has been notified. If you feel unwell, contact your doctor or seek urgent care.
                <button type="button" className="btn btn-ghost btn-sm" style={{ marginLeft: 8 }} onClick={() => setCritWarn(null)}>Dismiss</button>
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <input className="input" placeholder="BP e.g. 120/80" value={v.bp} onChange={(e) => setV({ ...v, bp: e.target.value })} />
              <input className="input" placeholder="Pulse" inputMode="numeric" value={v.pulse} onChange={(e) => setV({ ...v, pulse: e.target.value })} />
              <input className="input" placeholder="Weight (kg)" inputMode="decimal" value={v.weight} onChange={(e) => setV({ ...v, weight: e.target.value })} />
              <input className="input" placeholder="Glucose (mmol/L)" inputMode="decimal" value={v.glucose} onChange={(e) => setV({ ...v, glucose: e.target.value })} />
            </div>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={saveVital}>Save reading</button>
            {vitals.length >= 2 && (
              <div style={{ border: '1px solid var(--color-border)', borderRadius: 10, padding: '6px 12px' }}>
                {(() => {
                  const asc = [...vitals].reverse();
                  const sys = asc.map((r) => (r.bp ? Number(r.bp.split('/')[0]) : NaN)).filter((n) => !Number.isNaN(n));
                  const pulse = asc.map((r) => r.pulse).filter((n): n is number => n != null);
                  const weight = asc.map((r) => r.weight).filter((n): n is number => n != null);
                  const glucose = asc.map((r) => r.glucose).filter((n): n is number => n != null);
                  return (
                    <>
                      <Sparkline label="BP (sys)" unit="" values={sys} color="#c0392b" flag={sys.length ? rangeFlag('sys', sys[sys.length - 1]) : null} />
                      <Sparkline label="Pulse" unit=" bpm" values={pulse} color="#2563A8" flag={pulse.length ? rangeFlag('pulse', pulse[pulse.length - 1]) : null} />
                      <Sparkline label="Weight" unit=" kg" values={weight} color="#8A7515" />
                      <Sparkline label="Glucose" unit="" values={glucose} color="#3F7A68" flag={glucose.length ? rangeFlag('glucose', glucose[glucose.length - 1]) : null} />
                    </>
                  );
                })()}
              </div>
            )}
            <div style={{ maxHeight: 220, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {vitals.length === 0 ? (
                <p className="muted" style={{ fontSize: 13 }}>No readings yet. Log your first above.</p>
              ) : (
                vitals.map((row) => (
                  <div key={row.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, borderBottom: '1px solid var(--color-border)', padding: '6px 0' }}>
                    <span>
                      {[row.bp && `BP ${row.bp}`, row.pulse && `${row.pulse} bpm`, row.weight && `${row.weight} kg`, row.glucose && `${row.glucose} mmol/L`].filter(Boolean).join(' · ')}
                    </span>
                    <span className="muted">{new Date(row.recordedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        {tab === 'reminders' && (
          <>
            {meds.length > 0 && (
              <div>
                <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>From your prescriptions — tap to fill:</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 4 }}>
                  {[...new Map(meds.map((m) => [m.name.toLowerCase(), m])).values()].slice(0, 8).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className="chip"
                      onClick={() => setR({ ...r, medicineName: m.name, dosage: m.strength ?? r.dosage })}
                    >
                      {m.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <input className="input" placeholder="Medicine name" value={r.medicineName} onChange={(e) => setR({ ...r, medicineName: e.target.value })} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <input className="input" placeholder="Dose e.g. 1 tablet" value={r.dosage} onChange={(e) => setR({ ...r, dosage: e.target.value })} />
                <input className="input" placeholder="Times 08:00,20:00" value={r.times} onChange={(e) => setR({ ...r, times: e.target.value })} />
              </div>
              <button type="button" className="btn btn-primary" disabled={busy} onClick={addReminder}>Add reminder</button>
            </div>
            <div style={{ maxHeight: 240, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
              {reminders.length === 0 ? (
                <p className="muted" style={{ fontSize: 13 }}>No reminders yet.</p>
              ) : (
                reminders.map((rem) => (
                  <div key={rem.id} style={{ border: '1px solid var(--color-border)', borderRadius: 10, padding: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: 14 }}>{rem.medicineName}</strong>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeReminder(rem.id)}>Remove</button>
                    </div>
                    {rem.dosage && <div className="muted" style={{ fontSize: 12.5 }}>{rem.dosage}</div>}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                      {rem.times.map((tm) => {
                        const taken = rem.takenTodaySlots.includes(tm);
                        return (
                          <button key={tm} type="button" className={`chip${taken ? ' active' : ''}`} onClick={() => !taken && markTaken(rem.id, tm)}>
                            {taken ? `✓ ${tm}` : tm}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        {tab === 'refill' && (
          <>
            <p className="muted" style={{ fontSize: 13 }}>Request a refill of your regular medicines — your doctor will review and re-issue.</p>
            {rxList.length > 0 && (
              <select className="input" value={selectedRx} onChange={(e) => setSelectedRx(e.target.value)}>
                <option value="">No specific prescription</option>
                {rxList.map((rx) => (
                  <option key={rx.id} value={rx.id}>
                    {(rx.issuedAt ? new Date(rx.issuedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Draft')}
                    {rx.dx ? ` · ${rx.dx}` : ''}{rx.doctor ? ` · ${rx.doctor}` : ''}
                  </option>
                ))}
              </select>
            )}
            <textarea className="input" rows={3} placeholder="Which medicines? Any notes for the doctor…" value={refillNote} onChange={(e) => setRefillNote(e.target.value)} />
            <button type="button" className="btn btn-primary" disabled={busy} onClick={requestRefill}>Request refill</button>
            <div style={{ maxHeight: 200, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {refills.map((rf) => (
                <div key={rf.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, borderBottom: '1px solid var(--color-border)', padding: '6px 0' }}>
                  <span>{rf.note ?? 'Refill request'}</span>
                  <span className={`chip${rf.status === 'approved' ? ' active' : ''}`}>{rf.status}</span>
                </div>
              ))}
            </div>
          </>
        )}

        {tab === 'reports' && (
          <>
            <p className="muted" style={{ fontSize: 13 }}>Your lab reports, MRI, X-ray & CT scans. Upload new ones from Scan / Upload.</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 320, overflowY: 'auto' }}>
              {reports.length === 0 ? (
                <p className="muted" style={{ fontSize: 13 }}>No reports uploaded yet.</p>
              ) : (
                reports.map((rp) => (
                  <div key={rp.id} style={{ display: 'flex', alignItems: 'center', gap: 10, borderBottom: '1px solid var(--color-border)', padding: '8px 0' }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600, fontSize: 13.5, textTransform: 'capitalize' }}>{rp.type || 'Report'}</div>
                      <div className="muted" style={{ fontSize: 12 }}>
                        {[rp.labSource, new Date(rp.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => void openAuthenticatedFile(rp.url)}>View</button>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        {tab === 'labs' && (
          <>
            <p className="muted" style={{ fontSize: 13 }}>Request diagnostic tests — clinic will schedule or arrange home collection.</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {LAB_CHIPS.map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`chip${labSelected.includes(t) ? ' active' : ''}`}
                  onClick={() =>
                    setLabSelected((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]))
                  }
                >
                  {t}
                </button>
              ))}
            </div>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}>
              <input type="checkbox" checked={labHome} onChange={(e) => setLabHome(e.target.checked)} />
              Home sample collection
            </label>
            <textarea className="input" rows={2} placeholder="Note (optional)" value={labNote} onChange={(e) => setLabNote(e.target.value)} />
            <button type="button" className="btn btn-primary" disabled={busy || labSelected.length === 0} onClick={() => void requestLab()}>
              Request lab order
            </button>
            <div style={{ maxHeight: 200, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {labOrders.length === 0 ? (
                <p className="muted" style={{ fontSize: 13 }}>No lab orders yet.</p>
              ) : (
                labOrders.map((o) => (
                  <div key={o.id} style={{ fontSize: 13, borderBottom: '1px solid var(--color-border)', padding: '6px 0' }}>
                    <div style={{ fontWeight: 600 }}>{o.tests.join(' · ')}</div>
                    <div className="muted">
                      {o.status.replace(/_/g, ' ')}
                      {o.homeCollection ? ' · home' : ''} · {new Date(o.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                ))
              )}
            </div>
            {labReports.length > 0 && (
              <>
                <div style={{ fontWeight: 700, fontSize: 14, marginTop: 8 }}>Your results</div>
                <div style={{ maxHeight: 280, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {labReports.map((rep) => (
                    <div key={rep.orderId} style={{ fontSize: 13, borderBottom: '1px solid var(--color-border)', paddingBottom: 8 }}>
                      <div style={{ fontWeight: 600 }}>{rep.tests.join(' · ') || 'Lab report'}</div>
                      <div className="muted">
                        Released {new Date(rep.releasedAt).toLocaleDateString()}
                        {rep.corrected ? ' · corrected report: this replaces an earlier one' : ''}
                      </div>
                      {rep.results.map((x, i) => (
                        <div key={`${x.analyte}-${i}`} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '3px 0' }}>
                          <span>{x.analyte}</span>
                          <span style={{ textAlign: 'right' }}>
                            <strong>
                              {x.value}
                              {x.unit ? ` ${x.unit}` : ''}
                            </strong>
                            {x.abnormal ? ` (${x.abnormal})` : ''}
                            {x.refText ? <span className="muted"> · ref {x.refText}</span> : null}
                          </span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
                <p className="muted" style={{ fontSize: 12 }}>Ask your doctor what these results mean for you.</p>
              </>
            )}
          </>
        )}

        {tab === 'vaccines' && (
          <>
            <p className="muted" style={{ fontSize: 13 }}>BD EPI childhood schedule — generate from date of birth.</p>
            <input className="input" placeholder="Child name" value={childName} onChange={(e) => setChildName(e.target.value)} />
            <input className="input" type="date" value={childDob} onChange={(e) => setChildDob(e.target.value)} />
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void createVaxSchedule()}>
              Create EPI schedule
            </button>
            <div style={{ maxHeight: 260, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {vaxItems.length === 0 ? (
                <p className="muted" style={{ fontSize: 13 }}>No vaccination schedule yet.</p>
              ) : (
                vaxItems.map((vax) => (
                  <div key={vax.id} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, borderBottom: '1px solid var(--color-border)', padding: '6px 0' }}>
                    <div style={{ flex: 1 }}>
                      <strong>{vax.vaccine}</strong> · {vax.childName}
                      <div className="muted">
                        Due {new Date(vax.dueAt).toLocaleDateString()} · {vax.status}
                      </div>
                    </div>
                    {vax.status !== 'done' && (
                      <button type="button" className="btn btn-soft btn-sm" disabled={busy} onClick={() => void markVax(vax.id)}>
                        Given
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}
