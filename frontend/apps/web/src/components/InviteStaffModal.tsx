import { useEffect, useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import type { PermissionKey } from '@connected-care/types';
import { temporaryPassword } from '../lib/temporary-password';

const DEFAULT_PERMS: PermissionKey[] = ['appts', 'register', 'queue'];

export interface InviteStaffFormData {
  role: 'assistant' | 'admin';
  name: string;
  phone: string;
  email: string;
  password: string;
  doctorId: string;
  chamberIds: string[];
  perms: PermissionKey[];
}

interface ChamberOption {
  id: string;
  name: string;
  city: string;
}

interface DoctorOption {
  id: string;
  name: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: InviteStaffFormData) => void;
  doctors: DoctorOption[];
  chambers: ChamberOption[];
  loading?: boolean;
}

export function InviteStaffModal({ open, onClose, onSubmit, doctors, chambers, loading }: Props) {
  const [role, setRole] = useState<'assistant' | 'admin'>('assistant');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState(temporaryPassword);
  const [doctorId, setDoctorId] = useState('');
  const [chamberIds, setChamberIds] = useState<string[]>([]);
  const [perms, setPerms] = useState<PermissionKey[]>(DEFAULT_PERMS);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setRole('assistant');
      setName('');
      setPhone('');
      setEmail('');
      setPassword(temporaryPassword());
      setDoctorId(doctors[0]?.id ?? '');
      setChamberIds([]);
      setPerms(DEFAULT_PERMS);
      setError(null);
    }
  }, [open, doctors]);

  if (!open) return null;

  const toggleChamber = (id: string) => {
    setChamberIds((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));
  };

  const handleSubmit = () => {
    if (!name.trim()) return setError('Name is required');
    if (!/^01\d{9}$/.test(phone.replace(/\s/g, ''))) return setError('Enter a valid 11-digit mobile');
    if (role === 'admin' && password.length < 6) return setError('Password must be at least 6 characters');
    if (role === 'assistant' && !doctorId) return setError('Select a supervising doctor');
    if (role === 'assistant' && !chamberIds.length) return setError('Select at least one chamber');
    setError(null);
    onSubmit({
      role,
      name: name.trim(),
      phone: phone.replace(/\s/g, ''),
      email: email.trim(),
      password,
      doctorId,
      chamberIds,
      perms,
    });
  };

  return (
    <div className="imodal-bg show" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="imodal" role="dialog" aria-modal="true" aria-labelledby="invite-staff-title">
        <div className="imodal-h">
          <UserPlus size={22} color="var(--color-primary)" />
          <h3 id="invite-staff-title">Invite staff</h3>
          <button type="button" className="imodal-x" onClick={onClose} aria-label="Close">
            <X size={17} />
          </button>
        </div>
        <div className="imodal-b" style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            {(['assistant', 'admin'] as const).map((r) => (
              <button
                key={r}
                type="button"
                className={`chip${role === r ? ' active' : ''}`}
                onClick={() => setRole(r)}
              >
                {r === 'assistant' ? 'Assistant' : 'Clinic admin'}
              </button>
            ))}
          </div>
          <label>
            <span className="muted" style={{ fontSize: 12 }}>Full name</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Fatima Rahman" />
          </label>
          <label>
            <span className="muted" style={{ fontSize: 12 }}>Mobile</span>
            <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" />
          </label>
          {role === 'admin' && (
            <>
              <label>
                <span className="muted" style={{ fontSize: 12 }}>Email (optional)</span>
                <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </label>
              <label>
                <span className="muted" style={{ fontSize: 12 }}>Temporary password</span>
                <input className="input" type="text" autoComplete="off" spellCheck={false} value={password} onChange={(e) => setPassword(e.target.value)} />
              </label>
            </>
          )}
          {role === 'assistant' && (
            <>
              <label>
                <span className="muted" style={{ fontSize: 12 }}>Supervising doctor</span>
                <select className="input" value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
                  <option value="">Select doctor…</option>
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </label>
              <div>
                <span className="muted" style={{ fontSize: 12 }}>Chambers</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                  {chambers.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={`chip${chamberIds.includes(c.id) ? ' active' : ''}`}
                      onClick={() => toggleChamber(c.id)}
                    >
                      {c.name} · {c.city}
                    </button>
                  ))}
                </div>
              </div>
              <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                Assistant receives an SMS/link to complete registration at /register?invite=…
              </p>
            </>
          )}
          {error && <p className="auth-error" style={{ margin: 0 }}>{error}</p>}
        </div>
        <div className="imodal-f">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary" onClick={handleSubmit} disabled={loading}>
            {loading ? 'Sending…' : role === 'assistant' ? 'Send invite' : 'Create admin'}
          </button>
        </div>
      </div>
    </div>
  );
}
