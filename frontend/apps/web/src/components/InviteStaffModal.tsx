import { useEffect, useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import type { PermissionKey } from '@connected-care/types';
import { temporaryPassword } from '../lib/temporary-password';

const DEFAULT_PERMS: PermissionKey[] = ['appts', 'register', 'queue'];

export const HOSPITAL_ROLE_PRESETS = [
  { slug: 'receptionist', label: 'Receptionist / Registration', portalRole: 'assistant', portalPath: '/desk' },
  { slug: 'cashier', label: 'Cashier & Billing', portalRole: 'assistant', portalPath: '/desk/billing' },
  { slug: 'icu_staff', label: 'Staff Nurse (ICU)', portalRole: 'assistant', portalPath: '/desk/critical-care' },
  { slug: 'pharmacist', label: 'Pharmacist & Stores', portalRole: 'assistant', portalPath: '/desk/pharmacy' },
  { slug: 'lab_technologist', label: 'Lab Technologist', portalRole: 'lab_tech', portalPath: '/lab' },
  { slug: 'pathologist', label: 'Pathologist', portalRole: 'lab_tech', portalPath: '/lab' },
  { slug: 'radiology_technician', label: 'Radiology Technician', portalRole: 'assistant', portalPath: '/desk/imaging' },
  { slug: 'accountant', label: 'Accountant / CFO', portalRole: 'admin', portalPath: '/admin/ledger' },
  { slug: 'hr_manager', label: 'HR Manager', portalRole: 'admin', portalPath: '/admin/hr' },
  { slug: 'biomedical_engineer', label: 'Biomedical Engineer', portalRole: 'assistant', portalPath: '/desk/equipment' },
  { slug: 'blood_bank_officer', label: 'Blood Bank Officer', portalRole: 'assistant', portalPath: '/desk/blood-bank' },
  { slug: 'procurement_manager', label: 'Procurement', portalRole: 'admin', portalPath: '/admin/procurement' },
  { slug: 'infection_control_officer', label: 'Quality & Infection Control', portalRole: 'admin', portalPath: '/admin/incidents' },
  { slug: 'ot_nurse', label: 'OT Nurse', portalRole: 'assistant', portalPath: '/desk/theatre' },
] as const;

export interface InviteStaffFormData {
  role: 'hospital_role' | 'assistant' | 'admin';
  presetSlug?: string;
  portalRole?: 'assistant' | 'admin' | 'lab_tech';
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
  defaultMode?: 'hospital_role' | 'assistant' | 'admin';
}

export function InviteStaffModal({ open, onClose, onSubmit, doctors, chambers, loading, defaultMode = 'hospital_role' }: Props) {
  const [role, setRole] = useState<'hospital_role' | 'assistant' | 'admin'>(defaultMode);
  const [presetSlug, setPresetSlug] = useState<string>(HOSPITAL_ROLE_PRESETS[0].slug);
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
      setRole(defaultMode);
      setPresetSlug(HOSPITAL_ROLE_PRESETS[0].slug);
      setName('');
      setPhone('');
      setEmail('');
      setPassword(temporaryPassword());
      setDoctorId(doctors[0]?.id ?? '');
      setChamberIds([]);
      setPerms(DEFAULT_PERMS);
      setError(null);
    }
  }, [open, doctors, defaultMode]);

  if (!open) return null;

  const selectedPreset = HOSPITAL_ROLE_PRESETS.find((p) => p.slug === presetSlug) ?? HOSPITAL_ROLE_PRESETS[0];

  const toggleChamber = (id: string) => {
    setChamberIds((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));
  };

  const handleSubmit = () => {
    if (!name.trim()) return setError('Name is required');
    if (!/^01\d{9}$/.test(phone.replace(/\s/g, ''))) return setError('Enter a valid 11-digit mobile');
    if ((role === 'admin' || role === 'hospital_role') && password.length < 6) return setError('Password must be at least 6 characters');
    if (role === 'assistant' && !doctorId) return setError('Select a supervising doctor');
    if (role === 'assistant' && !chamberIds.length) return setError('Select at least one chamber');
    setError(null);
    onSubmit({
      role,
      presetSlug: role === 'hospital_role' ? selectedPreset.slug : undefined,
      portalRole: role === 'hospital_role' ? selectedPreset.portalRole : undefined,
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
          <h3 id="invite-staff-title">Add or invite staff</h3>
          <button type="button" className="imodal-x" onClick={onClose} aria-label="Close">
            <X size={17} />
          </button>
        </div>
        <div className="imodal-b" style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {([
              ['hospital_role', 'Hospital role'],
              ['assistant', 'Doctor assistant invite'],
              ['admin', 'Clinic admin'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`chip${role === id ? ' active' : ''}`}
                onClick={() => setRole(id)}
              >
                {label}
              </button>
            ))}
          </div>

          {role === 'hospital_role' && (
            <label>
              <span className="muted" style={{ fontSize: 12 }}>Department role (individual login)</span>
              <select className="input" value={presetSlug} onChange={(e) => setPresetSlug(e.target.value)}>
                {HOSPITAL_ROLE_PRESETS.map((p) => (
                  <option key={p.slug} value={p.slug}>
                    {p.label} — {p.portalPath}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label>
            <span className="muted" style={{ fontSize: 12 }}>Full name</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Farhana Yasmin" />
          </label>
          <label>
            <span className="muted" style={{ fontSize: 12 }}>Mobile (login)</span>
            <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" />
          </label>

          {(role === 'admin' || role === 'hospital_role') && (
            <>
              <label>
                <span className="muted" style={{ fontSize: 12 }}>Email (optional)</span>
                <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </label>
              <label>
                <span className="muted" style={{ fontSize: 12 }}>Temporary password</span>
                <input className="input" type="text" autoComplete="off" spellCheck={false} value={password} onChange={(e) => setPassword(e.target.value)} />
              </label>
              {role === 'hospital_role' && (
                <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                  Creates an individual <strong>{selectedPreset.label}</strong> login for <code>{selectedPreset.portalPath}</code> with its preset permissions. You can adjust permissions anytime under Roles &amp; permissions.
                </p>
              )}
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
            {loading ? 'Saving…' : role === 'assistant' ? 'Send invite' : role === 'hospital_role' ? 'Create staff login' : 'Create admin'}
          </button>
        </div>
      </div>
    </div>
  );
}
