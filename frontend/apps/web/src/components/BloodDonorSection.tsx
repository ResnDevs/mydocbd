import { useState } from 'react';
import { BLOOD_GROUPS, BD_DISTRICTS } from '../lib/constants';

export type BloodDonorFields = {
  blood?: string | null;
  district?: string | null;
  area?: string | null;
  isBloodDonor?: boolean;
  lastDonationAt?: string | null;
  donationCount?: number;
};

type Props = {
  value: BloodDonorFields;
  onChange: (next: BloodDonorFields) => void;
  onSave: () => void | Promise<void>;
  onRecordDonation?: () => void | Promise<void>;
  saving?: boolean;
  recording?: boolean;
  showBloodGroup?: boolean;
  bloodReadOnly?: string;
};

export function BloodDonorSection({
  value,
  onChange,
  onSave,
  onRecordDonation,
  saving,
  recording,
  showBloodGroup = true,
  bloodReadOnly,
}: Props) {
  const [error, setError] = useState<string | null>(null);

  const handleSave = () => {
    if (value.isBloodDonor) {
      if (showBloodGroup && !value.blood && !bloodReadOnly) {
        setError('Blood group is required for donors');
        return;
      }
      if (!value.district?.trim() || !value.area?.trim()) {
        setError('District and area are required for donors');
        return;
      }
    }
    setError(null);
    void onSave();
  };

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
        <input
          type="checkbox"
          checked={!!value.isBloodDonor}
          onChange={(e) => onChange({ ...value, isBloodDonor: e.target.checked })}
          style={{ marginTop: 3 }}
        />
        <span>
          <strong>Register as blood donor</strong>
          <span className="muted" style={{ display: 'block', fontSize: 12, marginTop: 2 }}>
            List yourself in the emergency donor directory
          </span>
        </span>
      </label>

      {value.isBloodDonor && (
        <>
          {showBloodGroup ? (
            <div className="auth-field">
              <label>Blood group</label>
              <select
                className="input"
                value={value.blood ?? ''}
                onChange={(e) => onChange({ ...value, blood: e.target.value })}
              >
                <option value="">Select…</option>
                {BLOOD_GROUPS.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>
          ) : bloodReadOnly ? (
            <div className="auth-field">
              <label>Blood group</label>
              <input className="input" value={bloodReadOnly} readOnly />
            </div>
          ) : null}

          <div className="grid-2" style={{ gap: 12 }}>
            <div className="auth-field">
              <label>District</label>
              <select
                className="input"
                value={value.district ?? ''}
                onChange={(e) => onChange({ ...value, district: e.target.value })}
              >
                <option value="">Select district…</option>
                {BD_DISTRICTS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div className="auth-field">
              <label>Area / locality</label>
              <input
                className="input"
                value={value.area ?? ''}
                onChange={(e) => onChange({ ...value, area: e.target.value })}
                placeholder="Dhanmondi, Mirpur…"
              />
            </div>
          </div>

          <div className="grid-2" style={{ gap: 12 }}>
            <div className="auth-field">
              <label>Last donation</label>
              <input
                className="input"
                type="date"
                value={value.lastDonationAt ? value.lastDonationAt.slice(0, 10) : ''}
                onChange={(e) =>
                  onChange({
                    ...value,
                    lastDonationAt: e.target.value ? new Date(e.target.value).toISOString() : null,
                  })
                }
              />
            </div>
            <div className="auth-field">
              <label>Total donations</label>
              <input className="input" value={value.donationCount ?? 0} readOnly />
            </div>
          </div>
        </>
      )}

      {error && <p className="auth-error" style={{ margin: 0 }}>{error}</p>}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-primary btn-sm" disabled={saving} onClick={handleSave}>
          {saving ? 'Saving…' : 'Save blood donor info'}
        </button>
        {value.isBloodDonor && onRecordDonation && (
          <button type="button" className="btn btn-soft btn-sm" disabled={recording} onClick={() => void onRecordDonation()}>
            {recording ? 'Recording…' : 'Record donation today'}
          </button>
        )}
      </div>
    </div>
  );
}
