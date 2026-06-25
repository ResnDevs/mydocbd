import { useTranslation } from 'react-i18next';
import { LangToggle } from '@/components/LangToggle';
import { Icon } from '@/components/Icon';
import { MedicineRow } from '@/components/MedicineRow';
import { useMedicines } from '@/context/MedicineContext';

const timeLabels: Record<string, string> = {
  morning: 'medicines.morning',
  noon: 'medicines.noon',
  night: 'medicines.night',
};

export function MedicinesPage() {
  const { t, i18n } = useTranslation();
  const { medicines, takenCount, loading } = useMedicines();
  const isBn = i18n.language === 'bn';
  const total = medicines.length || 1;
  const pct = Math.round((takenCount / total) * 100);

  const byTime = medicines.reduce<Record<string, typeof medicines>>((acc, m) => {
    const key = m.timeOfDay || 'morning';
    acc[key] = acc[key] ?? [];
    acc[key].push(m);
    return acc;
  }, {});

  if (loading) {
    return <p style={{ padding: 24, textAlign: 'center', color: 'var(--color-muted)' }}>Loading medicines…</p>;
  }

  return (
    <>
      <div className="apphead">
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <div style={{ flex: 1 }} />
          <LangToggle />
        </div>
      </div>
      <div className="pagetitle">
        <h1 className={isBn ? 'bn' : ''}>{t('medicines.title')}</h1>
        <p className={isBn ? 'bn' : ''}>{t('medicines.subtitle')}</p>
      </div>

      <div className="mcard">
        <div className="adh">
          <svg viewBox="0 0 36 36">
            <circle cx="18" cy="18" r="15.9" fill="none" stroke="var(--color-surface)" strokeWidth="3.5" />
            <circle
              cx="18"
              cy="18"
              r="15.9"
              fill="none"
              stroke="var(--color-success)"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeDasharray={`${pct} 100`}
              strokeDashoffset="25"
              transform="rotate(-90 18 18)"
            />
            <text x="18" y="20" textAnchor="middle" fontSize="9" fontWeight="700" fill="var(--color-heading)" fontFamily="Inter">
              {takenCount}/{medicines.length}
            </text>
          </svg>
          <div>
            <div className={`av${isBn ? ' bn' : ''}`}>{t('medicines.todaysAdherence')}</div>
            <div className={`at${isBn ? ' bn' : ''}`}>
              {takenCount === medicines.length && medicines.length > 0
                ? t('medicines.allTaken')
                : t('medicines.dosesRemaining', { count: Math.max(0, medicines.length - takenCount) })}
            </div>
          </div>
        </div>
      </div>

      {medicines.length === 0 ? (
        <p style={{ padding: 20, color: 'var(--color-muted)', textAlign: 'center' }}>
          No active medicines — prescriptions from your doctor will appear here.
        </p>
      ) : (
        Object.entries(byTime).map(([time, list]) => (
          <div key={time}>
            <div className="dose-time">
              <div className="icn" style={{ background: 'var(--tint-blue)', color: '#2563A8' }}>
                <Icon name={time === 'night' ? 'moon' : 'sun'} size={15} />
              </div>
              <h4 className={isBn ? 'bn' : ''}>{t(timeLabels[time] ?? 'medicines.morning')}</h4>
              <span className="cnt">{list.length}</span>
            </div>
            <div className="mcard">
              {list.map((m) => (
                <MedicineRow key={m.id} med={m} />
              ))}
            </div>
          </div>
        ))
      )}
      <div style={{ height: 8 }} />
    </>
  );
}
