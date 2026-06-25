import { useTranslation } from 'react-i18next';
import { LangToggle } from '@/components/LangToggle';
import { Icon } from '@/components/Icon';
import { MedicineRow } from '@/components/MedicineRow';
import { useCarePlan, type CarePlanMed } from '@/hooks/useCarePlan';

const timeBlocks = [
  { key: 'morning' as const, icon: 'sun', tint: 'var(--tint-blue)', fg: '#2563A8', labelKey: 'carePlan.morning' },
  { key: 'afternoon' as const, icon: 'noon', tint: 'var(--tint-yellow)', fg: '#8A7515', labelKey: 'carePlan.afternoon' },
  { key: 'evening' as const, icon: 'moon', tint: 'var(--tint-mint)', fg: '#3F7A68', labelKey: 'carePlan.evening' },
];

function toMedicineRow(med: CarePlanMed, timeOfDay: string) {
  return {
    id: med.id,
    name: med.name,
    generic: med.generic ?? undefined,
    strength: med.strength ?? undefined,
    timeOfDay,
    when: med.when,
    taken: med.taken,
  };
}

export function CarePlanPage() {
  const { t, i18n } = useTranslation();
  const { carePlan, loading } = useCarePlan();
  const isBn = i18n.language === 'bn';

  const issuedLabel = carePlan.issuedAt
    ? new Date(carePlan.issuedAt).toLocaleDateString(isBn ? 'bn-BD' : 'en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : null;

  if (loading) {
    return <p style={{ padding: 24, textAlign: 'center', color: 'var(--color-muted)' }}>{t('carePlan.loading')}</p>;
  }

  const hasSchedule =
    carePlan.schedule.morning.length > 0 ||
    carePlan.schedule.afternoon.length > 0 ||
    carePlan.schedule.evening.length > 0;

  return (
    <>
      <div className="apphead">
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <div style={{ flex: 1 }} />
          <LangToggle />
        </div>
      </div>
      <div className="pagetitle">
        <h1 className={isBn ? 'bn' : ''}>{t('carePlan.title')}</h1>
        <p className={isBn ? 'bn' : ''}>{t('carePlan.subtitle')}</p>
      </div>

      {carePlan.allergies.length > 0 && (
        <div className="care-warn mcard">
          <div className="care-warn-ic">
            <Icon name="shield" size={20} />
          </div>
          <div>
            <div className={`care-warn-t${isBn ? ' bn' : ''}`}>{t('carePlan.allergyWarning')}</div>
            <div className={`care-warn-d${isBn ? ' bn' : ''}`}>{carePlan.allergies.join(', ')}</div>
          </div>
        </div>
      )}

      <div className="mcard care-dx">
        <div className="care-dx-lbl">{t('carePlan.diagnosis')}</div>
        <div className={`care-dx-val${isBn ? ' bn' : ''}`}>
          {carePlan.diagnosis ?? t('carePlan.noDiagnosis')}
        </div>
        {carePlan.conditions.length > 0 && (
          <div className="chipscroll" style={{ padding: '10px 0 0', margin: 0 }}>
            {carePlan.conditions.map((c) => (
              <span key={c} className={`chip${isBn ? ' bn' : ''}`}>
                {c}
              </span>
            ))}
          </div>
        )}
        {(carePlan.doctorName || issuedLabel) && (
          <div className={`care-dx-meta${isBn ? ' bn' : ''}`}>
            {carePlan.doctorName}
            {carePlan.doctorName && issuedLabel ? ' · ' : ''}
            {issuedLabel}
          </div>
        )}
      </div>

      {carePlan.clinicalNote && (
        <div className="mcard">
          <div className={`care-dx-lbl${isBn ? ' bn' : ''}`}>{t('carePlan.doctorNote')}</div>
          <p className={`care-note${isBn ? ' bn' : ''}`}>{carePlan.clinicalNote}</p>
        </div>
      )}

      {carePlan.lifestyleAdvice.length > 0 && (
        <>
          <div className="section-h">
            <h3 className={isBn ? 'bn' : ''}>{t('carePlan.lifestyle')}</h3>
          </div>
          <div className="chipscroll">
            {carePlan.lifestyleAdvice.map((a) => (
              <span key={a} className={`chip active${isBn ? ' bn' : ''}`} style={{ cursor: 'default' }}>
                {a}
              </span>
            ))}
          </div>
        </>
      )}

      {carePlan.rulesToFollow.length > 0 && (
        <>
          <div className="section-h">
            <h3 className={isBn ? 'bn' : ''}>{t('carePlan.rules')}</h3>
          </div>
          <div className="mcard">
            <ul className={`care-rules${isBn ? ' bn' : ''}`}>
              {carePlan.rulesToFollow.map((rule) => (
                <li key={rule}>
                  <Icon name="check" size={16} />
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
            <p className={`care-source${isBn ? ' bn' : ''}`}>{t('carePlan.fromDoctor')}</p>
          </div>
        </>
      )}

      {hasSchedule && (
        <>
          <div className="section-h">
            <h3 className={isBn ? 'bn' : ''}>{t('carePlan.medicineSchedule')}</h3>
          </div>
          {timeBlocks.map(({ key, icon, tint, fg, labelKey }) => {
            const list = carePlan.schedule[key];
            if (list.length === 0) return null;
            const timeMap = { morning: 'morning', afternoon: 'noon', evening: 'night' } as const;
            return (
              <div key={key}>
                <div className="dose-time">
                  <div className="icn" style={{ background: tint, color: fg }}>
                    <Icon name={icon} size={15} />
                  </div>
                  <h4 className={isBn ? 'bn' : ''}>{t(labelKey)}</h4>
                  <span className="cnt">{list.length}</span>
                </div>
                <div className="mcard">
                  {list.map((m) => (
                    <MedicineRow key={m.id} med={toMedicineRow(m, timeMap[key])} />
                  ))}
                </div>
              </div>
            );
          })}
        </>
      )}

      {carePlan.shareToken && (
        <div className="mcard" style={{ marginBottom: 14 }}>
          <button
            type="button"
            className={`btn btn-soft btn-sm${isBn ? ' bn' : ''}`}
            style={{ width: '100%' }}
            onClick={() => window.open(`/rx/${carePlan.shareToken}`, '_blank')}
          >
            <Icon name="rx" size={17} /> {t('carePlan.viewPrescription')}
          </button>
        </div>
      )}

      <div style={{ height: 8 }} />
    </>
  );
}
