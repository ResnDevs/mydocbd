import { useState } from 'react';

export type VitalsInput = {
  bp?: string;
  pulse?: number;
  weight?: number;
  glucose?: number;
  temp?: number;
  notes?: string;
};

/** Shared vitals capture used by doctor history + assistant desk. */
export function VitalsCaptureForm({
  onSave,
  saving,
  onCancel,
  compact,
}: {
  onSave: (body: VitalsInput) => void | Promise<void>;
  saving?: boolean;
  onCancel?: () => void;
  compact?: boolean;
}) {
  const [bp, setBp] = useState('');
  const [pulse, setPulse] = useState('');
  const [weight, setWeight] = useState('');
  const [glucose, setGlucose] = useState('');
  const [temp, setTemp] = useState('');
  const [notes, setNotes] = useState('');

  const submit = () => {
    const body: VitalsInput = {};
    if (bp.trim()) body.bp = bp.trim();
    if (pulse) body.pulse = Number(pulse);
    if (weight) body.weight = Number(weight);
    if (glucose) body.glucose = Number(glucose);
    if (temp) body.temp = Number(temp);
    if (notes.trim()) body.notes = notes.trim();
    if (!body.bp && body.pulse == null && body.weight == null && body.glucose == null && body.temp == null) return;
    void onSave(body);
  };

  return (
    <div>
      <div
        style={{
          padding: compact ? '12px 0' : 20,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
          gap: 12,
        }}
      >
        <div className="auth-field">
          <label>BP</label>
          <input className="input" placeholder="120/80" value={bp} onChange={(e) => setBp(e.target.value)} />
        </div>
        <div className="auth-field">
          <label>Pulse</label>
          <input className="input" type="number" placeholder="72" value={pulse} onChange={(e) => setPulse(e.target.value)} />
        </div>
        <div className="auth-field">
          <label>Weight (kg)</label>
          <input className="input" type="number" placeholder="68" value={weight} onChange={(e) => setWeight(e.target.value)} />
        </div>
        <div className="auth-field">
          <label>Glucose</label>
          <input className="input" type="number" placeholder="5.5" value={glucose} onChange={(e) => setGlucose(e.target.value)} />
        </div>
        <div className="auth-field">
          <label>Temp (°C)</label>
          <input className="input" type="number" step="0.1" placeholder="36.6" value={temp} onChange={(e) => setTemp(e.target.value)} />
        </div>
        <div className="auth-field" style={{ gridColumn: '1 / -1' }}>
          <label>Notes</label>
          <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" />
        </div>
      </div>
      <div style={{ display: 'flex', gap: 10, padding: compact ? '0' : '0 20px 20px' }}>
        <button type="button" className="btn btn-primary btn-sm" disabled={saving} onClick={submit}>
          {saving ? 'Saving…' : 'Save vitals'}
        </button>
        {onCancel && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}
