import { useEffect, useState } from 'react';
import { Stethoscope, X } from 'lucide-react';
import { MEDICAL_SPECIALTIES } from '../lib/constants';
import { temporaryPassword } from '../lib/temporary-password';

export interface AddDoctorFormData {
  name: string;
  phone: string;
  email: string;
  password: string;
  specialty: string;
  bmdc: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: AddDoctorFormData) => void;
  loading?: boolean;
}

export function AddDoctorModal({ open, onClose, onSubmit, loading }: Props) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState(temporaryPassword);
  const [specialty, setSpecialty] = useState('');
  const [customSpecialty, setCustomSpecialty] = useState('');
  const [bmdc, setBmdc] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName('');
      setPhone('');
      setEmail('');
      setPassword(temporaryPassword());
      setSpecialty('');
      setCustomSpecialty('');
      setBmdc('');
      setError(null);
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = () => {
    if (!name.trim()) return setError('Name is required');
    if (!/^01\d{9}$/.test(phone.replace(/\s/g, ''))) return setError('Enter a valid 11-digit mobile');
    if (password.length < 6) return setError('Password must be at least 6 characters');
    const resolvedSpecialty = specialty === 'Other' ? customSpecialty.trim() : specialty.trim();
    if (!resolvedSpecialty) return setError('Specialty is required');
    if (!bmdc.trim()) return setError('BMDC registration number is required');
    setError(null);
    onSubmit({
      name: name.trim(),
      phone: phone.replace(/\s/g, ''),
      email: email.trim(),
      password,
      specialty: resolvedSpecialty,
      bmdc: bmdc.trim(),
    });
  };

  return (
    <div className="imodal-bg show" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="imodal" role="dialog" aria-modal="true" aria-labelledby="add-doctor-title">
        <div className="imodal-h">
          <Stethoscope size={22} color="var(--color-primary)" />
          <h3 id="add-doctor-title">Add doctor</h3>
          <button type="button" className="imodal-x" onClick={onClose} aria-label="Close">
            <X size={17} />
          </button>
        </div>
        <div className="imodal-b" style={{ display: 'grid', gap: 12 }}>
          <label>
            <span className="muted" style={{ fontSize: 12 }}>Full name</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Dr. Rezaul Ahmed" />
          </label>
          <label>
            <span className="muted" style={{ fontSize: 12 }}>Mobile</span>
            <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" />
          </label>
          <label>
            <span className="muted" style={{ fontSize: 12 }}>Email (optional)</span>
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="doctor@clinic.com" />
          </label>
          <label>
            <span className="muted" style={{ fontSize: 12 }}>Temporary password</span>
            <input className="input" type="text" autoComplete="off" spellCheck={false} value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <label>
            <span className="muted" style={{ fontSize: 12 }}>Specialty</span>
            <select className="input" value={specialty} onChange={(e) => setSpecialty(e.target.value)}>
              <option value="">Select specialty…</option>
              {MEDICAL_SPECIALTIES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>
          {specialty === 'Other' && (
            <label>
              <span className="muted" style={{ fontSize: 12 }}>Your specialty</span>
              <input className="input" value={customSpecialty} onChange={(e) => setCustomSpecialty(e.target.value)} placeholder="e.g. Sports Medicine" />
            </label>
          )}
          <label>
            <span className="muted" style={{ fontSize: 12 }}>BMDC registration (required)</span>
            <input className="input" value={bmdc} onChange={(e) => setBmdc(e.target.value)} placeholder="A-12345" />
          </label>
          {error && <p className="auth-error" style={{ margin: 0 }}>{error}</p>}
        </div>
        <div className="imodal-f">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary" onClick={handleSubmit} disabled={loading}>
            {loading ? 'Adding…' : 'Add doctor'}
          </button>
        </div>
      </div>
    </div>
  );
}
