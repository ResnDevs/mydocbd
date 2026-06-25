import { useTranslation } from 'react-i18next';
import { LangToggle } from '@/components/LangToggle';
import { Icon } from '@/components/Icon';
import { MedicineRow } from '@/components/MedicineRow';
import { useMobileShell } from '@/context/MobileShellContext';
import { useMedicines } from '@/context/MedicineContext';
import { usePatient } from '@/context/PatientContext';
import { useCarePlan } from '@/hooks/useCarePlan';
import type { MobileTab } from '@/components/PhoneShell';
import type { MedicalHistoryTab } from './MedicalHistoryPage';

interface HomePageProps {
  onTabChange: (tab: MobileTab) => void;
  onOpenHistory?: (tab: MedicalHistoryTab) => void;
}

export function HomePage({ onTabChange, onOpenHistory }: HomePageProps) {
  const { t, i18n } = useTranslation();
  const { openSheet } = useMobileShell();
  const { medicines, loading: medsLoading } = useMedicines();
  const { profile, history, prescriptions, problems, reports, alerts, appointments, queueStatus, loading: profileLoading } = usePatient();
  const { carePlan } = useCarePlan();
  const upcomingVideo = appointments.find((a) => a.status !== 'cancelled' && a.type === 'video' && a.joinUrl);
  const isBn = i18n.language === 'bn';
  const patientName = profile ? (isBn && profile.nameBn ? profile.nameBn : profile.name) : '…';
  const latestRx = history.find((h) => h.cat === 'rx');

  const goHistory = (subTab: MedicalHistoryTab) => {
    if (onOpenHistory) onOpenHistory(subTab);
    else onTabChange('history');
  };

  const quickActions = [
    { icon: 'appt', bg: 'var(--tint-blue)', fg: '#2563A8', label: t('home.book'), action: () => onTabChange('appointments') },
    { icon: 'scan', bg: 'var(--tint-pink)', fg: '#8a3556', label: t('home.scanRx'), action: () => openSheet('scan') },
    { icon: 'ai', bg: 'var(--tint-mint)', fg: '#3F7A68', label: t('home.askAi'), action: () => openSheet('chat') },
    { icon: 'report', bg: 'var(--tint-yellow)', fg: '#8A7515', label: t('home.reports'), action: () => goHistory('reports') },
  ];

  const historyCards: {
    tab: MedicalHistoryTab;
    icon: string;
    bg: string;
    fg: string;
    label: string;
    meta: string;
    action?: () => void;
  }[] = [
    {
      tab: 'prescriptions',
      icon: 'rx',
      bg: 'var(--tint-primary)',
      fg: 'var(--color-primary)',
      label: t('medicalHistory.cards.prescriptions'),
      meta: prescriptions.length ? `${prescriptions.length} ${t('medicalHistory.cards.onFile')}` : t('medicalHistory.cards.none'),
    },
    {
      tab: 'problems',
      icon: 'followup',
      bg: 'var(--tint-orange)',
      fg: '#C2410C',
      label: t('medicalHistory.cards.problems'),
      meta: problems.length ? `${problems.filter((p) => p.active).length} ${t('medicalHistory.active')}` : t('medicalHistory.cards.none'),
    },
    {
      tab: 'reports',
      icon: 'report',
      bg: 'var(--tint-yellow)',
      fg: '#8A7515',
      label: t('medicalHistory.cards.reports'),
      meta: reports.length ? `${reports.length} ${t('medicalHistory.cards.onFile')}` : t('medicalHistory.cards.none'),
    },
    {
      tab: 'careplan' as const,
      icon: 'plan',
      bg: 'var(--tint-mint)',
      fg: '#3F7A68',
      label: t('medicalHistory.cards.carePlan'),
      meta: t('medicalHistory.cards.carePlanMeta'),
      action: () => onTabChange('careplan'),
    },
  ];

  return (
    <>
      <div className="apphead hero">
        <div className="greet-row">
          <div className="pav bn">{profile?.init ?? '?'}</div>
          <div className="greet-txt">
            <div className={`hi${isBn ? ' bn' : ''}`}>{t('greeting.morning')}</div>
            <div className={`nm${isBn ? ' bn' : ''}`}>{profileLoading ? '…' : patientName}</div>
          </div>
          <button type="button" className="bell" onClick={() => openSheet('alerts')}>
            {alerts.length > 0 && <span className="dot" />}
            <Icon name="bell" size={20} />
          </button>
        </div>
        <LangToggle dark />
      </div>

      {queueStatus?.inQueue && (
        <div className="mcard" style={{ marginBottom: 14, borderLeft: '4px solid var(--color-orange)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="med-pic" style={{ background: 'var(--tint-orange)', color: '#C2410C' }}>
              <Icon name="history" size={22} />
            </div>
            <div style={{ flex: 1 }}>
              <div className="med-name">{queueStatus.chamber}</div>
              <div className={`med-when${isBn ? ' bn' : ''}`}>
                Token {queueStatus.token} · {queueStatus.etaLabel}
              </div>
            </div>
          </div>
        </div>
      )}

      {upcomingVideo && (
        <div className="mcard" style={{ marginBottom: 14, borderLeft: '4px solid var(--color-primary)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="med-pic" style={{ background: 'var(--tint-blue)', color: '#2563A8' }}>
              <Icon name="appt" size={22} />
            </div>
            <div style={{ flex: 1 }}>
              <div className="med-name">{upcomingVideo.chamber}</div>
              <div className={`med-when${isBn ? ' bn' : ''}`}>
                {new Date(upcomingVideo.slotAt).toLocaleString('en-GB', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </div>
            </div>
            <a
              href={upcomingVideo.joinUrl!}
              target="_blank"
              rel="noopener noreferrer"
              className={`btn btn-primary btn-sm${isBn ? ' bn' : ''}`}
            >
              {t('appointments.joinVideo', { defaultValue: 'Join video' })}
            </a>
          </div>
        </div>
      )}

      <div className="qgrid">
        {quickActions.map((qa) => (
          <button key={qa.label} type="button" className="qa" onClick={qa.action}>
            <div className="ic" style={{ background: qa.bg, color: qa.fg }}>
              <Icon name={qa.icon} />
            </div>
            <div className={`t${isBn ? ' bn' : ''}`}>{qa.label}</div>
          </button>
        ))}
      </div>

      <div className="section-h">
        <h3 className={isBn ? ' bn' : ''}>{t('home.treatmentPlan')}</h3>
        <a
          role="button"
          tabIndex={0}
          onClick={() => onTabChange('careplan')}
          className={isBn ? 'bn' : ''}
        >
          {t('home.seeAll')}
        </a>
      </div>
      <div
        className="mcard"
        style={{ cursor: 'pointer' }}
        onClick={() => onTabChange('careplan')}
        role="button"
        tabIndex={0}
      >
        <div className="care-dx-lbl">{t('carePlan.diagnosis')}</div>
        <div className={`care-dx-val${isBn ? ' bn' : ''}`} style={{ fontSize: 16 }}>
          {carePlan.diagnosis ?? t('carePlan.noDiagnosis')}
        </div>
        {carePlan.lifestyleAdvice.length > 0 && (
          <div className="chipscroll" style={{ padding: '10px 0 0', margin: 0 }}>
            {carePlan.lifestyleAdvice.slice(0, 3).map((a) => (
              <span key={a} className={`chip active${isBn ? ' bn' : ''}`} style={{ cursor: 'inherit', fontSize: 12 }}>
                {a}
              </span>
            ))}
          </div>
        )}
        {carePlan.allergies.length > 0 && (
          <div className={`care-warn-d${isBn ? ' bn' : ''}`} style={{ marginTop: 10, fontSize: 12 }}>
            ⚠ {t('carePlan.allergyWarning')}: {carePlan.allergies.join(', ')}
          </div>
        )}
      </div>

      <div className="section-h">
        <h3 className={isBn ? ' bn' : ''}>{t('home.todaysMedicines')}</h3>
        <a role="button" tabIndex={0} onClick={() => onTabChange('medicines')} className={isBn ? 'bn' : ''}>
          {t('home.seeAll')}
        </a>
      </div>
      <div className="mcard">
        {medsLoading ? (
          <p style={{ padding: 16, color: 'var(--color-muted)', textAlign: 'center' }}>Loading…</p>
        ) : medicines.length === 0 ? (
          <p style={{ padding: 16, color: 'var(--color-muted)', textAlign: 'center' }}>No medicines for today</p>
        ) : (
          medicines.slice(0, 3).map((m) => <MedicineRow key={m.id} med={m} />)
        )}
      </div>

      <div className="section-h">
        <h3 className={isBn ? ' bn' : ''}>{t('medicalHistory.homeSection')}</h3>
        <a role="button" tabIndex={0} onClick={() => goHistory('prescriptions')} className={isBn ? 'bn' : ''}>
          {t('home.seeAll')}
        </a>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, padding: '0 16px 14px' }}>
        {historyCards.map((card) => (
          <button
            key={card.tab}
            type="button"
            className="mcard"
            style={{ margin: 0, textAlign: 'left', border: 'none', fontFamily: 'inherit', cursor: 'pointer' }}
            onClick={() => (card.action ? card.action() : goHistory(card.tab))}
          >
            <div className="med-pic" style={{ background: card.bg, color: card.fg, width: 40, height: 40, marginBottom: 8 }}>
              <Icon name={card.icon} size={20} />
            </div>
            <div className={`med-name${isBn ? ' bn' : ''}`} style={{ fontSize: 13.5 }}>{card.label}</div>
            <div className={`med-when${isBn ? ' bn' : ''}`} style={{ fontSize: 11.5 }}>{card.meta}</div>
          </button>
        ))}
      </div>

      <div className="section-h">
        <h3 className={isBn ? ' bn' : ''}>{t('home.latestPrescription')}</h3>
      </div>
      <div
        className="mcard"
        style={{ display: 'flex', alignItems: 'center', gap: 13, cursor: 'pointer' }}
        onClick={() => {
          if (prescriptions[0]?.shareToken) {
            window.open(`/rx/${prescriptions[0].shareToken}`, '_blank');
          } else if (latestRx?.shareToken) {
            window.open(`/rx/${latestRx.shareToken}`, '_blank');
          } else {
            goHistory('prescriptions');
          }
        }}
        role="button"
        tabIndex={0}
      >
        <div className="med-pic" style={{ background: 'var(--tint-primary)', color: 'var(--color-primary)' }}>
          <Icon name="rx" size={22} />
        </div>
        <div style={{ flex: 1 }}>
          <div className="med-name">
            {prescriptions[0]?.dx ?? latestRx?.summary ?? t('medicalHistory.emptyPrescriptions')}
          </div>
          <div className={`med-when${isBn ? ' bn' : ''}`}>
            {prescriptions[0]?.issuedAt
              ? new Date(prescriptions[0].issuedAt).toLocaleDateString(isBn ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
              : latestRx?.date ?? t('home.latestRxMeta')}
          </div>
        </div>
        <span style={{ color: 'var(--color-muted)' }}>
          <Icon name="chev" size={18} />
        </span>
      </div>
      <div style={{ height: 8 }} />
    </>
  );
}
