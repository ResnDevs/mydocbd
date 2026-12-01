import { useState } from 'react';
import { Card } from '@connected-care/ui';
import { usePortalT } from '../context/PortalI18nContext';
import type { RxExamination, RxSections } from '../lib/prescriptions';
import { COMMON_COMPLAINTS, COMMON_INVESTIGATIONS, FOLLOW_UP_DAYS } from '../lib/prescription-options';

/**
 * The sections of a Bangladeshi prescription beside the diagnosis and the
 * medicines: chief complaints (C/C), examination (O/E), history, the
 * investigations advised (Ix) and the follow-up. Each is a card in the
 * prescription builder, numbered by the page so the order reads as the paper
 * one does; each writes back the whole `RxSections` value.
 */

type CardProps = { num: number; value: RxSections; onChange: (next: RxSections) => void; locked: boolean };

/** A list of short lines with one-tap suggestions: used for complaints and for investigations. */
function ListCard({
  num, title, items, suggestions, placeholder, locked, onItems, hint,
}: {
  num: number;
  title: string;
  items: string[];
  suggestions: readonly string[];
  placeholder: string;
  locked: boolean;
  onItems: (items: string[]) => void;
  hint?: string;
}) {
  const t = usePortalT();
  const [draft, setDraft] = useState('');
  const add = (text: string) => {
    const v = text.trim();
    if (!v || items.some((i) => i.toLowerCase() === v.toLowerCase())) return;
    onItems([...items, v]);
    setDraft('');
  };
  return (
    <Card className="sec">
      <div className="sec-h">
        <span className="num">{num}</span>
        <h3>{title}</h3>
        {items.length > 0 && <span className="cnt">{items.length}</span>}
      </div>
      <div className="sec-b">
        {items.length > 0 && (
          <div className="tagrow">
            {items.map((a, i) => (
              <span key={`${i}-${a}`} className="tag">
                {a}
                {!locked && (
                  <button type="button" aria-label={`Remove ${a}`} onClick={() => onItems(items.filter((_, j) => j !== i))}>
                    ×
                  </button>
                )}
              </span>
            ))}
          </div>
        )}
        {!locked && (
          <>
            <div className={`suggrow${items.length ? ' rx-suggrow-gap' : ''}`}>
              {suggestions.map((text) => (
                <button key={text} type="button" className="sugg" disabled={items.includes(text)} onClick={() => add(text)}>
                  {text} <b>+</b>
                </button>
              ))}
            </div>
            <div className="addrow">
              <input
                className="input"
                placeholder={placeholder}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={200}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    add(draft);
                  }
                }}
              />
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => add(draft)}>
                {t('common.add', 'Add')}
              </button>
            </div>
            {hint && <p className="muted rx-hint">{hint}</p>}
          </>
        )}
      </div>
    </Card>
  );
}

export function ComplaintsCard({ num, value, onChange, locked }: CardProps) {
  const t = usePortalT();
  return (
    <ListCard
      num={num}
      title={t('prescription.complaints', 'Chief complaints (C/C)')}
      items={value.chiefComplaints}
      suggestions={COMMON_COMPLAINTS}
      placeholder={t('prescription.addComplaint', 'Add a complaint, e.g. Fever for 3 days…')}
      locked={locked}
      onItems={(chiefComplaints) => onChange({ ...value, chiefComplaints })}
      hint={t('prescription.complaintsHint', 'Tap a complaint, then add how long in the box if you like: "Fever for 3 days".')}
    />
  );
}

export function InvestigationsCard({ num, value, onChange, locked }: CardProps) {
  const t = usePortalT();
  return (
    <ListCard
      num={num}
      title={t('prescription.investigations', 'Investigations (Ix)')}
      items={value.investigations}
      suggestions={COMMON_INVESTIGATIONS}
      placeholder={t('prescription.addInvestigation', 'Add a test, e.g. S. electrolytes…')}
      locked={locked}
      onItems={(investigations) => onChange({ ...value, investigations })}
    />
  );
}

/** The readings of O/E, each with its unit and the range a form will accept. */
const READINGS: Array<{ key: Exclude<keyof RxExamination, 'notes' | 'bp'>; label: string; unit: string; min: number; max: number; step: number }> = [
  { key: 'pulse', label: 'Pulse', unit: '/min', min: 20, max: 250, step: 1 },
  { key: 'tempF', label: 'Temp', unit: '°F', min: 90, max: 110, step: 0.1 },
  { key: 'spo2', label: 'SpO₂', unit: '%', min: 50, max: 100, step: 1 },
  { key: 'rr', label: 'Resp. rate', unit: '/min', min: 5, max: 80, step: 1 },
  { key: 'weightKg', label: 'Weight', unit: 'kg', min: 0.5, max: 350, step: 0.1 },
  { key: 'heightCm', label: 'Height', unit: 'cm', min: 30, max: 250, step: 0.5 },
];

export function ExaminationCard({ num, value, onChange, locked }: CardProps) {
  const t = usePortalT();
  const exam = value.examination;
  const set = (patch: Partial<RxExamination>) => onChange({ ...value, examination: { ...exam, ...patch } });
  const bpOk = !exam.bp || /^\d{2,3}\/\d{2,3}$/.test(exam.bp.trim());
  const bmi = exam.weightKg && exam.heightCm ? exam.weightKg / (exam.heightCm / 100) ** 2 : null;
  return (
    <Card className="sec">
      <div className="sec-h">
        <span className="num">{num}</span>
        <h3>{t('prescription.examination', 'On examination (O/E)')}</h3>
      </div>
      <div className="sec-b">
        <div className="rx-exam-grid">
          <label className="rx-exam-field">
            <span>{t('prescription.bp', 'BP')}</span>
            <div className="rx-exam-input">
              <input
                className={`input${bpOk ? '' : ' invalid'}`}
                inputMode="numeric"
                placeholder="120/80"
                value={exam.bp ?? ''}
                disabled={locked}
                maxLength={7}
                onChange={(e) => set({ bp: e.target.value.replace(/[^\d/]/g, '') || undefined })}
                aria-invalid={!bpOk}
              />
              <em>mmHg</em>
            </div>
          </label>
          {READINGS.map((r) => (
            <label key={r.key} className="rx-exam-field">
              <span>{r.label}</span>
              <div className="rx-exam-input">
                <input
                  className="input"
                  type="number"
                  inputMode="decimal"
                  min={r.min}
                  max={r.max}
                  step={r.step}
                  value={exam[r.key] ?? ''}
                  disabled={locked}
                  onChange={(e) => set({ [r.key]: e.target.value === '' ? undefined : Number(e.target.value) })}
                />
                <em>{r.unit}</em>
              </div>
            </label>
          ))}
        </div>
        {!bpOk && <p className="rx-hint" style={{ color: 'var(--color-danger)' }}>{t('prescription.bpFormat', 'Write blood pressure like 120/80.')}</p>}
        {bmi && bmi > 8 && bmi < 80 && <p className="muted rx-hint">BMI {bmi.toFixed(1)}</p>}
        <textarea
          className="input"
          rows={2}
          value={exam.notes ?? ''}
          disabled={locked}
          maxLength={1000}
          onChange={(e) => set({ notes: e.target.value || undefined })}
          placeholder={t('prescription.examNotes', 'Other findings, e.g. Chest: clear. Anaemia: mild. Oedema: nil…')}
          style={{ marginTop: 10 }}
        />
      </div>
    </Card>
  );
}

export function HistoryCard({ num, value, onChange, locked }: CardProps) {
  const t = usePortalT();
  return (
    <Card className="sec">
      <div className="sec-h">
        <span className="num">{num}</span>
        <h3>{t('prescription.history', 'History')}</h3>
      </div>
      <div className="sec-b">
        <textarea
          className="input"
          rows={2}
          value={value.history}
          disabled={locked}
          maxLength={2000}
          onChange={(e) => onChange({ ...value, history: e.target.value })}
          placeholder={t('prescription.historyPlaceholder', 'Past illness, drug history, family history… e.g. Known diabetic for 5 years, on metformin.')}
        />
      </div>
    </Card>
  );
}

export function FollowUpCard({ num, value, onChange, locked }: CardProps) {
  const t = usePortalT();
  const days = value.followUpDays;
  const when = days ? new Date(Date.now() + days * 86_400_000).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : null;
  const label = (d: number) => (d % 30 === 0 && d >= 30 ? `${d / 30} month${d === 30 ? '' : 's'}` : `${d} days`);
  return (
    <Card className="sec">
      <div className="sec-h">
        <span className="num">{num}</span>
        <h3>{t('prescription.followUp', 'Follow-up')}</h3>
      </div>
      <div className="sec-b">
        {!locked && (
          <div className="suggrow">
            {FOLLOW_UP_DAYS.map((d) => (
              <button key={d} type="button" className={`sugg${days === d ? ' on' : ''}`} aria-pressed={days === d} onClick={() => onChange({ ...value, followUpDays: days === d ? null : d })}>
                {label(d)}
              </button>
            ))}
          </div>
        )}
        <div className="addrow" style={{ marginTop: 10 }}>
          <input
            className="input"
            type="number"
            min={1}
            max={365}
            style={{ maxWidth: 110 }}
            value={days ?? ''}
            disabled={locked}
            aria-label={t('prescription.followUpDays', 'Come back after (days)')}
            placeholder={t('prescription.days', 'Days')}
            onChange={(e) => {
              const n = e.target.value === '' ? null : Math.round(Number(e.target.value));
              onChange({ ...value, followUpDays: n && n >= 1 && n <= 365 ? n : null });
            }}
          />
          <input
            className="input"
            value={value.followUpNote}
            disabled={locked}
            maxLength={200}
            onChange={(e) => onChange({ ...value, followUpNote: e.target.value })}
            placeholder={t('prescription.followUpNote', 'e.g. with the reports, fasting…')}
          />
        </div>
        {when && <p className="muted rx-hint">{t('prescription.followUpOn', 'Next visit')}: {when}</p>}
      </div>
    </Card>
  );
}
