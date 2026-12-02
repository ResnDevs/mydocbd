import { useState } from 'react';
import type { HistoryEvent } from '@connected-care/types';
import { Badge, Card } from '@connected-care/ui';
import { FileText, Pill, Calendar, AlertTriangle, Printer } from 'lucide-react';

const doctorNames: Record<string, string> = {
  RA: 'Dr. Rezaul Ahmed',
  SK: 'Dr. Sadia Karim',
  MH: 'Dr. Mahbub Hasan',
};

type View = 'timeline' | 'dossier' | 'chronicle';
type HistoryEventWithRx = HistoryEvent & { prescriptionId?: string | null };

export function HistoryViewSwitcher({ events, onPrintRx }: { events: HistoryEvent[]; onPrintRx?: (prescriptionId: string) => void }) {
  const [view, setView] = useState<View>('timeline');
  const views: View[] = ['timeline', 'dossier', 'chronicle'];
  const viewNum = views.indexOf(view) + 1;

  return (
    <>
      <div className="viewbar">
        <div className="seg">
          <button
            type="button"
            className={`seg-btn${view === 'timeline' ? ' active' : ''}`}
            onClick={() => setView('timeline')}
          >
            Unified Timeline
          </button>
          <button
            type="button"
            className={`seg-btn${view === 'dossier' ? ' active' : ''}`}
            onClick={() => setView('dossier')}
          >
            Split Dossier
          </button>
          <button
            type="button"
            className={`seg-btn${view === 'chronicle' ? ' active' : ''}`}
            onClick={() => setView('chronicle')}
          >
            Visit Chronicle
          </button>
        </div>
        <div className="viewbar-hint muted">
          Direction <b style={{ color: 'var(--color-heading)' }}>{viewNum}</b> of 3 · same patient data, three ways to read it
        </div>
      </div>
      {view === 'timeline' && <TimelineView events={events as HistoryEventWithRx[]} onPrintRx={onPrintRx} />}
      {view === 'dossier' && <DossierView events={events as HistoryEventWithRx[]} onPrintRx={onPrintRx} />}
      {view === 'chronicle' && <ChronicleView events={events as HistoryEventWithRx[]} onPrintRx={onPrintRx} />}
    </>
  );
}

function TimelineView({ events, onPrintRx }: { events: HistoryEventWithRx[]; onPrintRx?: (prescriptionId: string) => void }) {
  const months = [...new Set(events.map((e) => e.monFull))];
  return (
    <div className="tl">
      {months.map((month) => (
        <div key={month}>
          <div className="tl-month">
            <span className="ml">{month}</span>
            <div className="mline" />
          </div>
          {events
            .filter((e) => e.monFull === month)
            .map((e) => (
              <div key={e.id} className="tl-row">
                <div className="tl-date">
                  <div className="d">{e.date}</div>
                  <div className="m">{e.mon}</div>
                </div>
                <div className="tl-rail">
                  <div className="tl-dot" style={{ background: e.color[0], color: e.color[1] }}>
                    {e.cat === 'rx' ? <Pill size={16} /> : e.cat === 'report' ? <FileText size={16} /> : <Calendar size={16} />}
                  </div>
                </div>
                <div className="tl-card">
                  <Card>
                    <div className="tl-cardtop">
                      <span className="tl-type">{e.type}</span>
                      {e.status && (
                        <Badge variant={e.status[0] === 'b-success' ? 'success' : e.status[0] === 'b-yellow' ? 'yellow' : 'primary'}>
                          {e.status[1]}
                        </Badge>
                      )}
                      <span className="tl-doc">
                        <span className="dav avatar-init" style={{ background: 'var(--tint-blue)' }}>
                          {e.doc}
                        </span>
                        {doctorNames[e.doc] ?? e.doc}
                      </span>
                      {e.cat === 'rx' && e.prescriptionId && onPrintRx && (
                        <button type="button" className="btn btn-soft btn-sm" style={{ marginLeft: 'auto' }} onClick={() => onPrintRx(e.prescriptionId!)}>
                          <Printer size={13} /> Print Rx
                        </button>
                      )}
                    </div>
                    <div className="tl-summary">{e.summary}</div>
                    {e.chiefComplaints && e.chiefComplaints.length > 0 && (
                      <div style={{ marginTop: 8, fontSize: 13, color: 'var(--color-text)' }}>
                        <b>C/C:</b> {e.chiefComplaints.join(', ')}
                      </div>
                    )}
                    {e.dx && (
                      <div style={{ marginTop: 8, fontSize: 13, fontWeight: 600, color: 'var(--color-heading)' }}>
                        Dx: {e.dx}
                      </div>
                    )}
                    {e.investigations && e.investigations.length > 0 && (
                      <div style={{ marginTop: 6, fontSize: 13, color: 'var(--color-text)' }}>
                        <b>Ix:</b> {e.investigations.join(', ')}
                      </div>
                    )}
                    {e.followUpDays ? (
                      <div style={{ marginTop: 6, fontSize: 13, color: 'var(--color-muted)' }}>Follow-up after {e.followUpDays} days</div>
                    ) : null}
                    {e.meds && (
                      <div className="tl-meds">
                        {e.meds.map((m, i) => (
                          <span key={i} className="chip chip-sm">
                            {m[0]} · {m[1]}
                          </span>
                        ))}
                      </div>
                    )}
                    {e.advice && e.advice.length > 0 && (
                      <ul style={{ marginTop: 8, paddingLeft: 18, fontSize: 13 }}>
                        {e.advice.map((a) => (
                          <li key={a}>{a}</li>
                        ))}
                      </ul>
                    )}
                    {e.clinicalNote && (
                      <p style={{ marginTop: 8, fontSize: 13, lineHeight: 1.5, color: 'var(--color-text)' }}>{e.clinicalNote}</p>
                    )}
                    {e.attach && (
                      <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {e.attach.map((a) => (
                          <div key={a.n} className="chip" style={{ justifyContent: 'flex-start' }}>
                            <FileText size={14} /> {a.n} — {a.findings}
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>
                </div>
              </div>
            ))}
        </div>
      ))}
    </div>
  );
}

function DossierView({ events, onPrintRx }: { events: HistoryEventWithRx[]; onPrintRx?: (prescriptionId: string) => void }) {
  const rx = events.filter((e) => e.cat === 'rx');
  const reports = events.filter((e) => e.cat === 'report' || e.cat === 'scan');
  const visits = events.filter((e) => e.cat === 'appt' || e.cat === 'follow');

  return (
    <div className="dos-grid grid-3">
      <section className="card dos-col">
        <div className="card-h">
          <h3>Prescriptions</h3>
          <Badge variant="primary">{rx.length}</Badge>
        </div>
        <div style={{ padding: '0 0 8px' }}>
          {rx.map((e) => (
            <div key={e.id} className="dos-item" style={{ padding: '12px 20px', borderBottom: '1px solid var(--color-border)' }}>
              <div className="dos-date" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span>{e.date} {e.mon} {e.year}</span>
                {e.prescriptionId && onPrintRx && (
                  <button type="button" className="btn btn-soft btn-sm" onClick={() => onPrintRx(e.prescriptionId!)}>
                    <Printer size={13} /> Print
                  </button>
                )}
              </div>
              <div className="dos-body">
                <b>{e.dx}</b>
                <p>{e.summary}</p>
                {e.meds?.map((m, i) => (
                  <div key={i} className="chip chip-sm" style={{ marginTop: 4 }}>
                    {m[0]} — {m[2]} · {m[3]}
                  </div>
                ))}
                {e.clinicalNote && (
                  <p style={{ marginTop: 8, fontSize: 13, lineHeight: 1.5 }}>{e.clinicalNote}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="card dos-col">
        <div className="card-h">
          <h3>Reports &amp; Scans</h3>
          <Badge variant="blue">{reports.length}</Badge>
        </div>
        <div style={{ padding: '0 0 8px' }}>
          {reports.map((e) => (
            <div key={e.id} className="dos-item" style={{ padding: '12px 20px', borderBottom: '1px solid var(--color-border)' }}>
              <div className="dos-date">
                {e.date} {e.mon}
              </div>
              <div className="dos-body">
                <b>{e.type}</b>
                <p>{e.summary}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="card dos-col">
        <div className="card-h">
          <h3>Visits &amp; Follow-ups</h3>
          <Badge variant="mint">{visits.length}</Badge>
        </div>
        <div style={{ padding: '0 0 8px' }}>
          {visits.map((e) => (
            <div key={e.id} className="dos-item" style={{ padding: '12px 20px', borderBottom: '1px solid var(--color-border)' }}>
              <div className="dos-date">
                {e.date} {e.mon}
              </div>
              <div className="dos-body">
                <b>{e.type}</b>
                <p>{e.summary}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function ChronicleView({ events, onPrintRx }: { events: HistoryEventWithRx[]; onPrintRx?: (prescriptionId: string) => void }) {
  const visits = events.filter((e) => ['rx', 'appt', 'report', 'note'].includes(e.cat));
  return (
    <div className="chron-list" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {visits.map((e) => (
        <div key={e.id} className="chron-card card" style={{ padding: '18px 22px' }}>
          <div className="chron-head">
            <div>
              <div className="chron-date">
                {e.date} {e.monFull}
              </div>
              <div className="chron-title">{e.type}</div>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              {e.cat === 'rx' && e.prescriptionId && onPrintRx && (
                <button type="button" className="btn btn-soft btn-sm" onClick={() => onPrintRx(e.prescriptionId!)}>
                  <Printer size={13} /> Print Rx
                </button>
              )}
              <Badge variant={e.cat === 'rx' ? 'primary' : e.cat === 'report' ? 'blue' : 'mint'}>
                {e.cat}
              </Badge>
            </div>
          </div>
          <p className="chron-summary">{e.summary}</p>
          {e.unverified && (
            <div className="flag flag-warn" style={{ marginTop: 8 }}>
              <AlertTriangle size={13} /> Unverified scan — needs doctor review
            </div>
          )}
          {e.advice && e.advice.length > 0 && (
            <ul style={{ marginTop: 10, paddingLeft: 18, fontSize: 13 }}>
              {e.advice.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          )}
          {e.clinicalNote && (
            <p style={{ marginTop: 10, fontSize: 13, lineHeight: 1.5 }}>{e.clinicalNote}</p>
          )}
        </div>
      ))}
    </div>
  );
}
