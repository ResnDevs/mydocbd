import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LangToggle } from '@/components/LangToggle';
import { Icon } from '@/components/Icon';
import {
  usePatient,
  uploadPatientReport,
  type PatientPrescription,
  type PatientProblem,
  type PatientReport,
} from '@/context/PatientContext';
import { useMedicines } from '@/context/MedicineContext';
import { openAuthenticatedFile } from '@/lib/api';
import { useToast } from '@/context/ToastContext';

export type MedicalHistoryTab = 'prescriptions' | 'problems' | 'reports' | 'careplan';

const tabs: { id: MedicalHistoryTab; key: string; icon: string }[] = [
  { id: 'prescriptions', key: 'medicalHistory.tabs.prescriptions', icon: 'rx' },
  { id: 'problems', key: 'medicalHistory.tabs.problems', icon: 'followup' },
  { id: 'reports', key: 'medicalHistory.tabs.reports', icon: 'report' },
  { id: 'careplan', key: 'medicalHistory.tabs.carePlan', icon: 'pill' },
];

function formatDate(iso: string | null, locale: string) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(locale === 'bn' ? 'bn-BD' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

interface MedicalHistoryPageProps {
  initialTab?: MedicalHistoryTab;
  variant?: 'mobile' | 'desktop';
}

export function MedicalHistoryPage({ initialTab = 'prescriptions', variant = 'mobile' }: MedicalHistoryPageProps) {
  const { t, i18n } = useTranslation();
  const { prescriptions, problems, reports, appointments, profile, loading, refresh } = usePatient();
  const { medicines } = useMedicines();
  const { showToast } = useToast();
  const [tab, setTab] = useState<MedicalHistoryTab>(initialTab);
  const [expandedRx, setExpandedRx] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const isBn = i18n.language === 'bn';
  const locale = i18n.language;

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const latestRx = prescriptions[0];
  const upcomingAppt = appointments.find((a) => a.status !== 'cancelled');

  const openRx = (rx: PatientPrescription) => {
    if (rx.shareToken) window.open(`/rx/${rx.shareToken}`, '_blank');
  };

  const header =
    variant === 'mobile' ? (
      <>
        <div className="apphead">
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <div style={{ flex: 1 }} />
            <LangToggle />
          </div>
        </div>
        <div className="pagetitle">
          <h1 className={isBn ? 'bn' : ''}>{t('medicalHistory.title')}</h1>
          <p className={isBn ? 'bn' : ''}>{t('medicalHistory.subtitle')}</p>
        </div>
      </>
    ) : (
      <div className="mh-desktop-head">
        <div className={`section-title${isBn ? ' bn' : ''}`}>{t('medicalHistory.title')}</div>
        <div className={`section-sub${isBn ? ' bn' : ''}`} style={{ marginBottom: 0 }}>
          {t('medicalHistory.subtitle')}
        </div>
      </div>
    );

  return (
    <>
      {header}
      <div className="chipscroll" style={variant === 'desktop' ? { paddingLeft: 0 } : undefined}>
        {tabs.map((f) => (
          <button
            key={f.id}
            type="button"
            className={`chip${tab === f.id ? ' active' : ''}${isBn ? ' bn' : ''}`}
            onClick={() => setTab(f.id)}
          >
            {t(f.key)}
          </button>
        ))}
      </div>

      {loading ? (
        <p style={{ padding: 24, textAlign: 'center', color: 'var(--color-muted)' }}>{t('medicalHistory.loading')}</p>
      ) : (
        <>
          {tab === 'prescriptions' && (
            <PrescriptionsTab
              items={prescriptions}
              expandedId={expandedRx}
              onToggle={(id) => setExpandedRx((prev) => (prev === id ? null : id))}
              onOpen={openRx}
              isBn={isBn}
              locale={locale}
              t={t}
            />
          )}
          {tab === 'problems' && <ProblemsTab items={problems} isBn={isBn} locale={locale} t={t} />}
          {tab === 'reports' && (
            <>
              <input
                ref={fileRef}
                type="file"
                accept="image/*,application/pdf"
                hidden
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file || !profile) return;
                  setUploading(true);
                  try {
                    await uploadPatientReport(profile.id, file, 'report');
                    refresh();
                    showToast(t('medicalHistory.reportUploaded'));
                  } catch {
                    showToast(t('medicalHistory.uploadFailed'));
                  } finally {
                    setUploading(false);
                    e.target.value = '';
                  }
                }}
              />
              <ReportsTab
                items={reports}
                isBn={isBn}
                locale={locale}
                t={t}
                uploading={uploading}
                onOpen={(url) =>
                  void openAuthenticatedFile(url).catch(() => showToast(t('medicalHistory.openFailed')))
                }
                onUploadClick={() => fileRef.current?.click()}
              />
            </>
          )}
          {tab === 'careplan' && (
            <CarePlanTab
              conditions={profile?.conditions ?? []}
              latestRx={latestRx}
              medicines={medicines}
              upcomingAppt={upcomingAppt}
              isBn={isBn}
              locale={locale}
              t={t}
            />
          )}
        </>
      )}
      <div style={{ height: 8 }} />
    </>
  );
}

function PrescriptionsTab({
  items,
  expandedId,
  onToggle,
  onOpen,
  isBn,
  locale,
  t,
}: {
  items: PatientPrescription[];
  expandedId: string | null;
  onToggle: (id: string) => void;
  onOpen: (rx: PatientPrescription) => void;
  isBn: boolean;
  locale: string;
  t: (key: string) => string;
}) {
  if (!items.length) {
    return <EmptyState message={t('medicalHistory.emptyPrescriptions')} isBn={isBn} />;
  }
  return (
    <div className="mh-tab-body" style={{ padding: '0 16px' }}>
      {items.map((rx) => {
        const open = expandedId === rx.id;
        return (
          <div key={rx.id} className="mcard" style={{ margin: '0 0 12px' }}>
            <div
              role="button"
              tabIndex={0}
              onClick={() => onToggle(rx.id)}
              style={{ cursor: 'pointer' }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                <div className="med-pic" style={{ background: 'var(--tint-primary)', color: 'var(--color-primary)' }}>
                  <Icon name="rx" size={22} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="med-name">{rx.doctorName}</div>
                  <div className={`med-when${isBn ? ' bn' : ''}`}>{formatDate(rx.issuedAt, locale)}</div>
                  {rx.dx && (
                    <div style={{ marginTop: 6, fontSize: 13.5, color: 'var(--color-heading)', fontWeight: 600 }}>
                      {rx.dx}
                    </div>
                  )}
                </div>
                <span style={{ display: 'inline-flex', transform: open ? 'rotate(-90deg)' : 'rotate(90deg)', color: 'var(--color-muted)' }}>
                  <Icon name="chev" size={18} />
                </span>
              </div>
            </div>
            {open && (
              <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--color-border)' }}>
                {rx.lines.length > 0 && (
                  <div style={{ marginBottom: 12 }}>
                    <div className={`mtl-type${isBn ? ' bn' : ''}`} style={{ marginBottom: 8 }}>
                      {t('medicalHistory.medicines')}
                    </div>
                    {rx.lines.map((m, i) => (
                      <div key={i} style={{ display: 'flex', gap: 8, padding: '8px 0', borderBottom: i < rx.lines.length - 1 ? '1px solid var(--color-border)' : undefined }}>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontWeight: 600, fontSize: 14 }}>{m.name}</div>
                          {m.generic && <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>{m.generic}</div>}
                        </div>
                        <div style={{ fontSize: 12.5, color: 'var(--color-text)', textAlign: 'right' }}>
                          {m.dose} · {m.timing}
                          <br />
                          {m.duration}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {rx.advice.length > 0 && (
                  <div style={{ marginBottom: 12 }}>
                    <div className={`mtl-type${isBn ? ' bn' : ''}`} style={{ marginBottom: 6 }}>
                      {t('medicalHistory.advice')}
                    </div>
                    <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, color: 'var(--color-text)' }}>
                      {rx.advice.map((a) => (
                        <li key={a} className={isBn ? 'bn' : ''}>{a}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {rx.clinicalNote?.trim() && (
                  <div style={{ marginBottom: 12, fontSize: 13, color: 'var(--color-text)', whiteSpace: 'pre-wrap' }}>
                    <div className={`mtl-type${isBn ? ' bn' : ''}`} style={{ marginBottom: 4 }}>{t('medicalHistory.notes')}</div>
                    {rx.clinicalNote}
                  </div>
                )}
                {rx.shareToken && (
                  <button type="button" className={`btn btn-soft btn-sm${isBn ? ' bn' : ''}`} onClick={() => onOpen(rx)}>
                    {t('medicalHistory.viewFullRx')}
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ProblemsTab({
  items,
  isBn,
  locale,
  t,
}: {
  items: PatientProblem[];
  isBn: boolean;
  locale: string;
  t: (key: string, opts?: Record<string, string>) => string;
}) {
  if (!items.length) {
    return <EmptyState message={t('medicalHistory.emptyProblems')} isBn={isBn} />;
  }
  const sourceLabel = (source: string) => {
    if (source === 'condition') return t('medicalHistory.sourceCondition');
    if (source === 'prescription') return t('medicalHistory.sourcePrescription');
    return t('medicalHistory.sourceVisit');
  };
  const sourceColor: Record<string, [string, string]> = {
    condition: ['var(--tint-orange)', '#C2410C'],
    prescription: ['var(--tint-primary)', 'var(--color-primary)'],
    visit: ['var(--tint-mint)', '#3F7A68'],
  };
  return (
    <div className="mh-tab-body" style={{ padding: '0 16px' }}>
      {items.map((p) => {
        const colors = sourceColor[p.source] ?? sourceColor.prescription;
        return (
          <div key={p.id} className="mcard" style={{ margin: '0 0 12px', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <div className="med-pic" style={{ background: colors[0], color: colors[1] }}>
              <Icon name="followup" size={22} />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div className="med-name">{p.diagnosis}</div>
                {p.active && (
                  <span className="badge b-mint" style={{ fontSize: 11 }}>
                    {t('medicalHistory.active')}
                  </span>
                )}
              </div>
              <div className={`med-when${isBn ? ' bn' : ''}`}>
                {sourceLabel(p.source)}
                {p.date ? ` · ${formatDate(p.date, locale)}` : ''}
                {p.doctorName ? ` · ${p.doctorName}` : ''}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ReportsTab({
  items,
  isBn,
  locale,
  t,
  uploading,
  onUploadClick,
  onOpen,
}: {
  items: PatientReport[];
  isBn: boolean;
  locale: string;
  t: (key: string) => string;
  uploading: boolean;
  onUploadClick: () => void;
  onOpen: (url: string) => void;
}) {
  return (
    <div className="mh-tab-body" style={{ padding: '0 16px' }}>
      <div style={{ marginBottom: 12 }}>
        <button type="button" className={`btn btn-ghost btn-sm${isBn ? ' bn' : ''}`} disabled={uploading} onClick={onUploadClick}>
          <Icon name="upload" size={16} /> {uploading ? t('medicalHistory.uploading') : t('medicalHistory.uploadReport')}
        </button>
      </div>
      {!items.length ? (
        <EmptyState message={t('medicalHistory.emptyReports')} isBn={isBn} />
      ) : (
        items.map((r) => (
          <div key={r.id} className="mcard" style={{ margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="med-pic" style={{ background: 'var(--tint-yellow)', color: '#8A7515' }}>
              <Icon name="report" size={22} />
            </div>
            <div style={{ flex: 1 }}>
              <div className="med-name">
                {r.type}
                {r.labSource ? ` · ${r.labSource}` : ''}
              </div>
              <div className={`med-when${isBn ? ' bn' : ''}`}>{formatDate(r.createdAt, locale)}</div>
            </div>
            <button
              type="button"
              className={`btn btn-soft btn-sm${isBn ? ' bn' : ''}`}
              onClick={() => onOpen(r.url)}
            >
              {t('medicalHistory.open')}
            </button>
          </div>
        ))
      )}
    </div>
  );
}

function CarePlanTab({
  conditions,
  latestRx,
  medicines,
  upcomingAppt,
  isBn,
  locale,
  t,
}: {
  conditions: string[];
  latestRx?: PatientPrescription;
  medicines: Array<{ name: string; when?: string }>;
  upcomingAppt?: { slotAt: string; chamber: string } | null;
  isBn: boolean;
  locale: string;
  t: (key: string) => string;
}) {
  return (
    <div className="mh-tab-body" style={{ padding: '0 16px' }}>
      {conditions.length > 0 && (
        <div className="mcard" style={{ margin: '0 0 12px' }}>
          <div className={`mtl-type${isBn ? ' bn' : ''}`} style={{ marginBottom: 8 }}>{t('medicalHistory.careConditions')}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {conditions.map((c) => (
              <span key={c} className="chip active" style={{ fontSize: 12 }}>{c}</span>
            ))}
          </div>
        </div>
      )}
      {latestRx?.advice && latestRx.advice.length > 0 && (
        <div className="mcard" style={{ margin: '0 0 12px' }}>
          <div className={`mtl-type${isBn ? ' bn' : ''}`} style={{ marginBottom: 8 }}>{t('medicalHistory.careAdvice')}</div>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5 }}>
            {latestRx.advice.map((a) => (
              <li key={a} className={isBn ? 'bn' : ''}>{a}</li>
            ))}
          </ul>
        </div>
      )}
      {medicines.length > 0 && (
        <div className="mcard" style={{ margin: '0 0 12px' }}>
          <div className={`mtl-type${isBn ? ' bn' : ''}`} style={{ marginBottom: 8 }}>{t('medicalHistory.careMedicines')}</div>
          {medicines.slice(0, 6).map((m) => (
            <div key={m.name} style={{ padding: '6px 0', fontSize: 13.5, borderBottom: '1px solid var(--color-border)' }}>
              <strong>{m.name}</strong>
              {m.when && <span style={{ color: 'var(--color-muted)', marginLeft: 8 }}>{m.when}</span>}
            </div>
          ))}
        </div>
      )}
      {upcomingAppt && (
        <div className="mcard" style={{ margin: '0 0 12px', borderLeft: '4px solid var(--color-primary)' }}>
          <div className={`mtl-type${isBn ? ' bn' : ''}`} style={{ marginBottom: 4 }}>{t('medicalHistory.careFollowUp')}</div>
          <div className="med-name">{upcomingAppt.chamber}</div>
          <div className={`med-when${isBn ? ' bn' : ''}`}>{formatDate(upcomingAppt.slotAt, locale)}</div>
        </div>
      )}
      {!conditions.length && !latestRx?.advice?.length && !medicines.length && !upcomingAppt && (
        <EmptyState message={t('medicalHistory.emptyCarePlan')} isBn={isBn} />
      )}
    </div>
  );
}

function EmptyState({ message, isBn }: { message: string; isBn: boolean }) {
  return (
    <p style={{ padding: 24, textAlign: 'center', color: 'var(--color-muted)' }} className={isBn ? 'bn' : ''}>
      {message}
    </p>
  );
}
