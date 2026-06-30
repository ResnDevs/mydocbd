import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Droplet } from 'lucide-react';
import { usePageMeta } from '../../hooks/usePageMeta';
import { BLOOD_GROUPS, BD_DISTRICTS } from '../../lib/constants';
import { registerPublicBloodDonor, validateBdMobile } from '../../lib/blood';

export default function BloodDonorRegisterPage() {
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [bloodGroup, setBloodGroup] = useState('O+');
  const [district, setDistrict] = useState('');
  const [area, setArea] = useState('');
  const [lastDonationAt, setLastDonationAt] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  usePageMeta({
    title: 'Register as blood donor',
    description: 'Join the Connected Care emergency blood donor directory',
    path: '/blood/register',
  });

  const submit = async () => {
    setError(null);
    if (name.trim().length < 2) {
      setError('Enter your full name');
      return;
    }
    const mobileErr = validateBdMobile(mobile);
    if (mobileErr) {
      setError(mobileErr);
      return;
    }
    if (!district) {
      setError('Select your district');
      return;
    }
    if (!area.trim()) {
      setError('Enter your area / locality');
      return;
    }
    setSubmitting(true);
    try {
      await registerPublicBloodDonor({
        name: name.trim(),
        mobile: mobile.replace(/\s/g, ''),
        bloodGroup,
        district,
        area: area.trim(),
        lastDonationAt: lastDonationAt ? new Date(lastDonationAt).toISOString() : null,
      });
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <div>
        <Link to="/blood" className="auth-back" style={{ marginBottom: 16, display: 'inline-flex' }}>
          <ArrowLeft size={18} /> Back to blood support
        </Link>
        <div className="card" style={{ padding: 32, textAlign: 'center' }}>
          <Droplet size={40} color="var(--color-danger)" style={{ marginBottom: 12 }} />
          <h1>Thank you for registering</h1>
          <p className="blood-page-lede">
            You are now listed in our donor directory. Our team may contact you when someone nearby needs your blood group.
          </p>
          <Link to="/blood/search" className="btn btn-primary" style={{ marginTop: 16 }}>
            Search donors
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div>
      <Link to="/blood" className="auth-back" style={{ marginBottom: 16, display: 'inline-flex' }}>
        <ArrowLeft size={18} /> Back to blood support
      </Link>
      <h1 className="blood-page-title">Register as a blood donor</h1>
      <p className="blood-page-lede">
        Join the emergency donor directory. Your contact details are shared only with verified blood requests.
      </p>

      <div className="card" style={{ padding: 24, maxWidth: 520, marginTop: 20 }}>
        <div className="auth-field">
          <label>Full name</label>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Md. Karim Hassan" />
        </div>
        <div className="auth-field">
          <label>Mobile</label>
          <input className="input" type="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="01XXXXXXXXX" />
        </div>
        <div className="auth-field">
          <label>Blood group</label>
          <select className="input" value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)}>
            {BLOOD_GROUPS.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
        </div>
        <div className="grid-2" style={{ gap: 12 }}>
          <div className="auth-field">
            <label>District</label>
            <select className="input" value={district} onChange={(e) => setDistrict(e.target.value)}>
              <option value="">Select…</option>
              {BD_DISTRICTS.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
          <div className="auth-field">
            <label>Area / locality</label>
            <input className="input" value={area} onChange={(e) => setArea(e.target.value)} placeholder="Dhanmondi, Mirpur…" />
          </div>
        </div>
        <div className="auth-field">
          <label>Last donation date (optional)</label>
          <input className="input" type="date" value={lastDonationAt} onChange={(e) => setLastDonationAt(e.target.value)} />
        </div>
        {error && <p className="auth-error">{error}</p>}
        <button type="button" className="btn btn-primary btn-lg" style={{ marginTop: 8 }} disabled={submitting} onClick={() => void submit()}>
          {submitting ? 'Submitting…' : 'Register as donor'}
        </button>
      </div>
    </div>
  );
}
