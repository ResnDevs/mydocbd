import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Sheet } from '@/components/Sheet';
import { bookSlots } from '@/data/patientData';

interface RescheduleSheetProps {
  open: boolean;
  onClose: () => void;
  chamberName?: string;
  currentSlot?: string;
  submitting?: boolean;
  onConfirm: (preferredSlot: string, reason?: string) => Promise<void>;
  modal?: boolean;
  viewport?: boolean;
}

function parseSlotTime(label: string) {
  const m = label.match(/(\d+):(\d+)\s*(AM|PM)/i);
  if (!m) return { h: 10, min: 0 };
  let h = Number(m[1]);
  const min = Number(m[2]);
  const pm = m[3].toUpperCase() === 'PM';
  if (pm && h < 12) h += 12;
  if (!pm && h === 12) h = 0;
  return { h, min };
}

export function RescheduleSheet({
  open,
  onClose,
  chamberName,
  currentSlot,
  submitting,
  onConfirm,
  modal = false,
  viewport = false,
}: RescheduleSheetProps) {
  const { t, i18n } = useTranslation();
  const isBn = i18n.language === 'bn';
  const bookDates = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const d = new Date();
        d.setDate(d.getDate() + i + 1);
        return { iso: d.toISOString().slice(0, 10), label: d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) };
      }),
    [],
  );
  const [dateIdx, setDateIdx] = useState(0);
  const [slot, setSlot] = useState(bookSlots[1] ?? '10:30 AM');
  const [reason, setReason] = useState('');

  const body = (
    <div className="sheet-body">
      {chamberName && (
        <p className="muted" style={{ marginBottom: 12, fontSize: 13 }}>
          {chamberName}
          {currentSlot && ` · ${new Date(currentSlot).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`}
        </p>
      )}
      <div className="section-h" style={{ marginBottom: 8 }}>
        <h3 className={isBn ? 'bn' : ''} style={{ fontSize: 14 }}>{t('reschedule.pickDate', { defaultValue: 'Preferred date' })}</h3>
      </div>
      <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 8 }}>
        {bookDates.map((d, i) => (
          <button
            key={d.iso}
            type="button"
            className={`chip${dateIdx === i ? ' active' : ''}`}
            onClick={() => setDateIdx(i)}
          >
            {d.label}
          </button>
        ))}
      </div>
      <div className="section-h" style={{ margin: '12px 0 8px' }}>
        <h3 className={isBn ? 'bn' : ''} style={{ fontSize: 14 }}>{t('reschedule.pickTime', { defaultValue: 'Preferred time' })}</h3>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        {bookSlots.map((s) => (
          <button key={s} type="button" className={`chip${slot === s ? ' active' : ''}`} onClick={() => setSlot(s)}>
            {s}
          </button>
        ))}
      </div>
      <textarea
        className="input"
        rows={2}
        placeholder={t('reschedule.reason', { defaultValue: 'Reason (optional)' })}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        style={{ marginBottom: 12 }}
      />
      <button
        type="button"
        className="btn btn-primary"
        style={{ width: '100%' }}
        disabled={submitting}
        onClick={() => void (async () => {
          const d = new Date(bookDates[dateIdx].iso);
          const { h, min } = parseSlotTime(slot);
          d.setHours(h, min, 0, 0);
          await onConfirm(d.toISOString(), reason.trim() || undefined);
          onClose();
        })()}
      >
        {submitting ? '…' : t('reschedule.confirm', { defaultValue: 'Request reschedule' })}
      </button>
    </div>
  );

  if (modal) {
    if (!open) return null;
    return (
      <div
        role="presentation"
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, background: 'rgba(19,18,42,.45)', zIndex: 1000, display: 'grid', placeItems: 'center', padding: 24 }}
      >
        <div role="dialog" onClick={(e) => e.stopPropagation()} className="pcard" style={{ width: 'min(480px, 100%)', maxHeight: '85vh', overflow: 'auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '16px 20px 0' }}>
            <h3 className={isBn ? 'bn' : ''} style={{ margin: 0 }}>{t('home.reschedule')}</h3>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>✕</button>
          </div>
          {body}
        </div>
      </div>
    );
  }

  return (
    <Sheet open={open} onClose={onClose} title={t('home.reschedule')} titleBn={isBn} viewport={viewport}>
      {body}
    </Sheet>
  );
}
