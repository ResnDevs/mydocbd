export interface RxPrintLine {
  name: string;
  generic?: string;
  dose: string;
  timing: string;
  duration: string;
}

export interface PrescriptionPrintProps {
  doctorName: string;
  doctorSpec: string;
  doctorBmdc?: string;
  clinicName?: string;
  /** Active chamber address/city line under the clinic name. */
  clinicAddress?: string | null;
  /** Active chamber logo (authed object URL). Shown beside the clinic name. */
  clinicLogoUrl?: string | null;
  /** Parent organization name + logo — shown when a clinic doctor prescribes inside an org. */
  orgName?: string | null;
  orgLogoUrl?: string | null;
  patientName: string;
  patientMeta: string;
  patientId?: string;
  date: string;
  dx: string;
  meds: RxPrintLine[];
  advice: string[];
  clinicalNote?: string;
  allergies?: string[];
  /** Doctor's uploaded signature image (authed URL or data URI). Rendered above the line. */
  signatureUrl?: string | null;
  /** Public verify URL — rendered as QR on the printed letterhead. */
  verifyUrl?: string | null;
}

export function PrescriptionPrintDoc({
  doctorName,
  doctorSpec,
  doctorBmdc,
  clinicName = 'Popular Diagnostics Group',
  clinicAddress,
  clinicLogoUrl,
  orgName,
  orgLogoUrl,
  patientName,
  patientMeta,
  patientId,
  date,
  dx,
  meds,
  advice,
  clinicalNote,
  allergies = [],
  signatureUrl,
  verifyUrl,
}: PrescriptionPrintProps) {
  return (
    <div className="rxdoc" id="rx-print-document" aria-hidden="true">
      <div className="rxdoc-page">
        <div className="rxdoc-head">
          <div className="rxdoc-doc">
            <div className="dn">{doctorName}</div>
            <div className="dq">{doctorSpec}{doctorBmdc ? ` · BMDC ${doctorBmdc}` : ''}</div>
          </div>
          <div className="rxdoc-clinic" style={{ display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'flex-end' }}>
            {(clinicLogoUrl || orgLogoUrl) && (
              <img
                src={clinicLogoUrl || orgLogoUrl || ''}
                alt=""
                style={{ maxHeight: 40, maxWidth: 80, objectFit: 'contain' }}
              />
            )}
            <div>
              <div className="cn">{clinicName}</div>
              <div>{clinicAddress || 'Bangladesh'}</div>
            </div>
            {verifyUrl && (
              <div className="rxdoc-qr">
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=72x72&margin=1&ecc=M&data=${encodeURIComponent(verifyUrl)}`}
                  alt="Verify prescription"
                  width={72}
                  height={72}
                />
                <div className="rxdoc-qr-cap">Verify</div>
              </div>
            )}
          </div>
        </div>
        <div className="rxdoc-pt">
          <div><span className="k">Patient: </span><span className="v">{patientName}</span></div>
          <div><span className="k">Age/Sex/Blood: </span><span className="v">{patientMeta}</span></div>
          {patientId && <div><span className="k">ID: </span><span className="v">{patientId}</span></div>}
          <div><span className="k">Date: </span><span className="v">{date}</span></div>
        </div>
        {allergies.length > 0 && (
          <div className="rxdoc-allergy">⚠ Allergy: {allergies.join(', ')}</div>
        )}
        <div className="rxdoc-body">
          <div className="rxdoc-left">
            <div className="rxdoc-sym">℞</div>
          </div>
          <div>
            <div className="rxdoc-sec">
              <h6>Diagnosis</h6>
              <div className="rxdoc-dx">{dx || '—'}</div>
            </div>
            <div className="rxdoc-sec">
              <h6>Medicines</h6>
              {meds.length === 0 ? (
                <div style={{ color: '#999' }}>No medicines</div>
              ) : (
                meds.map((m, i) => (
                  <div key={i} className="rxdoc-med">
                    <div className="l">
                      <b>{i + 1}. {m.name}</b>
                      {m.generic && <small>{m.generic}</small>}
                    </div>
                    <div className="r">
                      {m.dose}
                      <br />
                      <span style={{ fontWeight: 500, color: '#888' }}>{m.timing} · {m.duration}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
            {advice.length > 0 && (
              <div className="rxdoc-sec">
                <h6>Advice</h6>
                <div className="rxdoc-adv">
                  {advice.map((a) => (
                    <div key={a}>• {a}</div>
                  ))}
                </div>
              </div>
            )}
            {clinicalNote?.trim() && (
              <div className="rxdoc-sec">
                <h6>Clinical notes</h6>
                <div className="rxdoc-dx" style={{ fontWeight: 500, whiteSpace: 'pre-wrap' }}>{clinicalNote.trim()}</div>
              </div>
            )}
          </div>
        </div>
        <div className="rxdoc-foot">
          <div className="fl">
            MyDocBD · BMDC-aligned prescription
            {verifyUrl && (
              <div style={{ marginTop: 4, fontSize: 10, wordBreak: 'break-all', maxWidth: 280 }}>
                Verify: {verifyUrl}
              </div>
            )}
          </div>
          <div className="rxdoc-sig">
            {signatureUrl && (
              <img
                className="sig-img"
                src={signatureUrl}
                alt="Signature"
                style={{ maxHeight: 52, maxWidth: 180, objectFit: 'contain', display: 'block', margin: '0 auto -6px' }}
              />
            )}
            <div className="line" />
            <div className="t">{doctorName}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function printPrescription() {
  window.print();
}
