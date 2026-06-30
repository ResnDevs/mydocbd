import { useEffect, useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import type { Chamber, PermissionDef, PermissionKey } from '@connected-care/types';

export interface InviteFormData {
  contact: string;
  name: string;
  chamberIds: string[];
  perms: PermissionKey[];
}

interface Props {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: InviteFormData) => void;
  chambers: Chamber[];
  permissionDefs: PermissionDef[];
  initial?: Partial<InviteFormData>;
  title?: string;
  loading?: boolean;
}

const DEFAULT_PERMS: PermissionKey[] = ['appts', 'register', 'queue'];

export function InviteAssistantModal({
  open,
  onClose,
  onSubmit,
  chambers,
  permissionDefs,
  initial,
  title = 'Invite an assistant',
  loading = false,
}: Props) {
  const [contact, setContact] = useState('');
  const [name, setName] = useState('');
  const [chamberIds, setChamberIds] = useState<string[]>([]);
  const [perms, setPerms] = useState<PermissionKey[]>(DEFAULT_PERMS);
  const [errors, setErrors] = useState<{ contact?: string; chambers?: string }>({});

  useEffect(() => {
    if (open) {
      setContact(initial?.contact ?? '');
      setName(initial?.name ?? '');
      setChamberIds(initial?.chamberIds ?? []);
      setPerms(initial?.perms ?? DEFAULT_PERMS);
      setErrors({});
    }
  }, [open, initial]);

  if (!open) return null;

  const toggleChamber = (id: string) => {
    setChamberIds((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));
  };

  const togglePerm = (key: PermissionKey) => {
    setPerms((prev) => (prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key]));
  };

  const handleSubmit = () => {
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.trim());
    const isPhone = /^01[0-9]{9}$/.test(contact.replace(/\s/g, ''));
    const nextErrors: typeof errors = {};
    if (!isEmail && !isPhone) nextErrors.contact = 'Enter a valid email or 11-digit mobile';
    if (!chamberIds.length) nextErrors.chambers = 'Select at least one chamber';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    onSubmit({ contact: contact.trim(), name: name.trim() || 'New assistant', chamberIds, perms });
  };

  return (
    <div className="imodal-bg show" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="imodal" role="dialog" aria-modal="true" aria-labelledby="invite-title">
        <div className="imodal-h">
          <UserPlus size={22} color="var(--color-primary)" />
          <h3 id="invite-title">{title}</h3>
          <button type="button" className="imodal-x" onClick={onClose} aria-label="Close">
            <X size={17} />
          </button>
        </div>
        <div className="imodal-b">
          <div>
            <div className="imodal-step-h">1 · Contact</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="field">
                <label htmlFor="iContact">Email or mobile</label>
                <input
                  id="iContact"
                  className={`input${errors.contact ? ' invalid' : ''}`}
                  placeholder="email@clinic.bd or 01XXXXXXXXX"
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                />
                {errors.contact && <span className="ferr">{errors.contact}</span>}
              </div>
              <div className="field">
                <label htmlFor="iName">Name (optional)</label>
                <input
                  id="iName"
                  className="input"
                  placeholder="So they appear with a familiar name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
            </div>
          </div>
          <div>
            <div className="imodal-step-h">2 · Chambers they can manage</div>
            <div className="ch-grid">
              {chambers.map((c) => (
                <label key={c.id} className="chk">
                  <input
                    type="checkbox"
                    checked={chamberIds.includes(c.id)}
                    onChange={() => toggleChamber(c.id)}
                  />
                  <div>
                    <div className="t">{c.name}</div>
                    <div className="d">
                      {c.city} · {c.schedule}
                    </div>
                  </div>
                </label>
              ))}
            </div>
            {errors.chambers && <span className="ferr">{errors.chambers}</span>}
          </div>
          <div>
            <div className="imodal-step-h">3 · Permissions</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {permissionDefs.map((p) => (
                <label key={p.key} className="chk">
                  <input
                    type="checkbox"
                    checked={perms.includes(p.key)}
                    onChange={() => togglePerm(p.key)}
                  />
                  <div>
                    <div className="t">{p.label}</div>
                    <div className="d">{p.desc}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>
        </div>
        <p className="muted" style={{ margin: '0 16px 0', fontSize: 12 }}>
          Invitations are sent by email or SMS when configured. Otherwise the invite link is copied for you to share.
        </p>
        <div className="imodal-f">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={handleSubmit} disabled={loading}>
            {loading ? 'Sending…' : initial ? 'Save changes' : 'Send invite'}
          </button>
        </div>
      </div>
    </div>
  );
}
