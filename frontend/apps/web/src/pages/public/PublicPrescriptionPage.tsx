import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Printer, ShieldCheck } from 'lucide-react';
import { fetchPublicPrescription, sectionsFrom } from '../../lib/prescriptions';
import { PrescriptionPrintDoc, followUpText, printPrescription } from '../../components/PrescriptionPrintDoc';
import { VerifyQr, rxVerifyUrl } from '../../components/VerifyQr';

export default function PublicPrescriptionPage() {
  const { token = '' } = useParams();
  const { data, isLoading, error } = useQuery({
    queryKey: ['public-rx', token],
    queryFn: () => fetchPublicPrescription(token),
    enabled: !!token,
  });

  if (isLoading) {
    return <div className="rx-public-page"><p style={{ textAlign: 'center' }}>Loading prescription…</p></div>;
  }

  if (error || !data) {
    return (
      <div className="rx-public-page">
        <div className="rx-public-inner" style={{ textAlign: 'center', padding: 48 }}>
          <h1>Prescription not found</h1>
          <p className="text-muted">This link may have expired, been voided, or is invalid.</p>
          <Link to="/" className="btn btn-primary" style={{ marginTop: 16 }}>Go home</Link>
        </div>
      </div>
    );
  }

  const allergies = (data.patient.allergies as string[]) ?? [];
  const date = data.issuedAt ? new Date(data.issuedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
  const verifyUrl = rxVerifyUrl(token);
  const sections = sectionsFrom(data);
  const issued = data.issuedAt ? new Date(data.issuedAt) : new Date();
  const ex = sections.examination;
  const oe = [
    ex.bp && `BP ${ex.bp} mmHg`,
    ex.pulse !== undefined && `Pulse ${ex.pulse}/min`,
    ex.tempF !== undefined && `Temp ${ex.tempF}°F`,
    ex.spo2 !== undefined && `SpO₂ ${ex.spo2}%`,
    ex.rr !== undefined && `RR ${ex.rr}/min`,
    ex.weightKg !== undefined && `Wt ${ex.weightKg} kg`,
    ex.heightCm !== undefined && `Ht ${ex.heightCm} cm`,
  ].filter(Boolean) as string[];

  return (
    <div className="rx-public-page">
      <div className="rx-public-inner">
        <div
          style={{
            display: 'flex',
            gap: 14,
            alignItems: 'center',
            padding: '14px 16px',
            marginBottom: 16,
            border: '1px solid rgba(166,204,193,.45)',
            background: 'rgba(166,204,193,.12)',
            borderRadius: 12,
          }}
        >
          <ShieldCheck size={22} color="#2e7d52" />
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700, fontSize: 14 }}>Verified MyDocBD prescription</div>
            <div className="muted" style={{ fontSize: 12.5 }}>Issued digitally · QR-authenticated · status: {data.status}</div>
            {data.replaces && (
              <div style={{ fontSize: 12.5, fontWeight: 600, marginTop: 4 }}>
                This is a corrected prescription. It replaces the one this link was first sent for — follow this one.
              </div>
            )}
          </div>
          {verifyUrl && <VerifyQr url={verifyUrl} size={64} label="Share" />}
        </div>
        <div className="rx-public-actions">
          <button type="button" className="btn btn-primary" onClick={() => void printPrescription()}>
            <Printer size={16} /> Print / Save PDF
          </button>
          <Link to="/patient/desktop" className="btn btn-soft">Open patient portal</Link>
          <Link to="/login?next=%2Fpatient" className="btn btn-ghost">Sign in to portal</Link>
        </div>
        <div className="rxsheet" style={{ marginBottom: 24 }}>
          <div className="rxsheet-h">
            <div className="logo">C</div>
            <div>
              <div className="dn">{data.doctor.name}</div>
              <div className="dd">{data.doctor.spec}{data.doctor.bmdc ? ` · BMDC ${data.doctor.bmdc}` : ''}</div>
            </div>
          </div>
          <div className="rxsheet-pt">
            <div><span className="k">Patient: </span><span className="v">{data.patient.name}</span></div>
            <div><span className="k">Date: </span><span className="v">{date}</span></div>
          </div>
          <div className="rxsheet-body">
            {sections.chiefComplaints.length > 0 && (
              <div className="pv-sec">
                <h6>Chief complaints</h6>
                <ul className="pv-list">{sections.chiefComplaints.map((c) => <li key={c}>{c}</li>)}</ul>
              </div>
            )}
            {(oe.length > 0 || sections.examination.notes) && (
              <div className="pv-sec">
                <h6>On examination</h6>
                <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6 }}>
                  {oe.join(' · ')}
                  {sections.examination.notes ? <><br />{sections.examination.notes}</> : null}
                </p>
              </div>
            )}
            {sections.history.trim() && (
              <div className="pv-sec">
                <h6>History</h6>
                <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{sections.history.trim()}</p>
              </div>
            )}
            <div className="rxsym">℞</div>
            <div className="pv-sec">
              <h6>Diagnosis</h6>
              <div className="pv-dx">{data.dx}</div>
            </div>
            <div className="pv-sec">
              <h6>Medicines</h6>
              {data.lines.map((m, i) => (
                <div key={i} className="pv-med">
                  <div className="l"><b>{m.name}</b><small>{m.generic}</small></div>
                  <div className="r">{m.dose} · {m.duration}</div>
                </div>
              ))}
            </div>
            {(data.advice as string[])?.length > 0 && (
              <div className="pv-sec">
                <h6>Advice</h6>
                <ul className="pv-list">{(data.advice as string[]).map((a) => <li key={a}>{a}</li>)}</ul>
              </div>
            )}
            {sections.investigations.length > 0 && (
              <div className="pv-sec">
                <h6>Investigations advised</h6>
                <ul className="pv-list">{sections.investigations.map((c) => <li key={c}>{c}</li>)}</ul>
              </div>
            )}
            {(sections.followUpDays || sections.followUpNote) && (
              <div className="pv-sec">
                <h6>Follow-up</h6>
                <div className="pv-dx">
                  {sections.followUpDays ? `Come back ${followUpText(sections.followUpDays, issued)}` : 'Come back'}
                  {sections.followUpNote ? ` — ${sections.followUpNote}` : ''}
                </div>
              </div>
            )}
            {data.clinicalNote?.trim() && (
              <div className="pv-sec">
                <h6>Clinical notes</h6>
                <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{data.clinicalNote.trim()}</p>
              </div>
            )}
          </div>
          <div className="rxsheet-sign" style={{ display: 'flex', justifyContent: 'flex-end', padding: '18px 20px 20px' }}>
            <div style={{ textAlign: 'center', minWidth: 180 }}>
              {data.doctor.signatureUrl && (
                <img
                  src={data.doctor.signatureUrl}
                  alt="Signature"
                  style={{ maxHeight: 56, maxWidth: 180, objectFit: 'contain', display: 'block', margin: '0 auto 4px' }}
                />
              )}
              <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: 4, fontSize: 12.5 }}>
                <b>{data.doctor.name}</b>
                {data.doctor.bmdc ? <div style={{ color: 'var(--color-muted)' }}>BMDC {data.doctor.bmdc}</div> : null}
              </div>
            </div>
          </div>
        </div>
        <p className="text-muted" style={{ textAlign: 'center', fontSize: 13 }}>
          Shared securely via MyDocBD · SMS link works without registration
        </p>
      </div>
      <PrescriptionPrintDoc
        doctorName={data.doctor.name}
        doctorSpec={data.doctor.spec}
        doctorBmdc={data.doctor.bmdc}
        patientName={data.patient.name}
        patientMeta={`${data.patient.age}y ${data.patient.sex} · ${data.patient.blood}`}
        patientId={data.patientId}
        date={date}
        dx={data.dx ?? ''}
        meds={data.lines}
        advice={(data.advice as string[]) ?? []}
        clinicalNote={data.clinicalNote ?? undefined}
        sections={sections}
        issuedAt={issued.toISOString()}
        allergies={allergies}
        verifyUrl={verifyUrl}
      />
    </div>
  );
}
