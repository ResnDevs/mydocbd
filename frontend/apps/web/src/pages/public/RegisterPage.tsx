import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  apiGetInvite,
  apiRegisterAssistant,
  apiRegisterDoctor,
  apiRegisterPatient,
  apiRegisterSendOtp,
  apiRegisterVerifyOtp,
  roleHome,
} from '../../lib/api';
import { Building2, ChevronLeft, Eye, EyeOff, Lock, Mail, Phone, RefreshCw, Stethoscope, User, UserPlus } from 'lucide-react';
import { BLOOD_GROUPS, MEDICAL_SPECIALTIES, passwordStrength } from '../../lib/constants';

type AccountType = 'doctor' | 'patient';
type Step = 'type' | 'phone' | 'otp' | 'profile' | 'done';

const isDev = import.meta.env.DEV;

export default function RegisterPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get('invite');

  const [step, setStep] = useState<Step>(inviteToken ? 'phone' : 'type');
  const [accountType, setAccountType] = useState<AccountType>('patient');
  const [contact, setContact] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [signupToken, setSignupToken] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [invite, setInvite] = useState<{
    name: string;
    phone: string;
    doctorName: string;
    organizationName: string;
  } | null>(null);

  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [clinicName, setClinicName] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [bmdc, setBmdc] = useState('');
  const [age, setAge] = useState('');
  const [sex, setSex] = useState('M');
  const [blood, setBlood] = useState('B+');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [homePath, setHomePath] = useState('/login');
  const [pendingTour, setPendingTour] = useState(false);
  const [redirectIn, setRedirectIn] = useState(3);

  useEffect(() => {
    if (!inviteToken) return;
    apiGetInvite(inviteToken)
      .then((data) => {
        setInvite(data);
        setName(data.name);
        setPhone(data.phone);
      })
      .catch(() => setError('Invitation link is invalid or expired.'));
  }, [inviteToken]);

  const finish = (home: string, opts?: { showDoctorTour?: boolean }) => {
    if (opts?.showDoctorTour) {
      try {
        localStorage.removeItem('cc_doctor_tour_done');
      } catch {
        /* ignore */
      }
    }
    setHomePath(home);
    setPendingTour(!!opts?.showDoctorTour);
    setRedirectIn(3);
    setStep('done');
  };

  useEffect(() => {
    if (step !== 'done') return;
    if (redirectIn <= 0) {
      navigate(homePath);
      return;
    }
    const t = setTimeout(() => setRedirectIn((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [step, redirectIn, homePath, navigate]);

  const isEmail = (value: string) => value.includes('@');

  const sendOtp = async () => {
    setError(null);
    const value = (inviteToken ? phone : contact).trim();
    const normalized = isEmail(value) ? value.toLowerCase() : value.replace(/\s/g, '');
    if (!isEmail(normalized) && !/^01\d{9}$/.test(normalized)) {
      setError('Enter a valid mobile (01XXXXXXXXX) or email address');
      return;
    }
    try {
      await apiRegisterSendOtp(normalized);
      if (!inviteToken) setContact(normalized);
      setStep('otp');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send OTP');
    }
  };

  const verifyOtp = async () => {
    setError(null);
    try {
      if (inviteToken) {
        setStep('profile');
        return;
      }
      const res = await apiRegisterVerifyOtp(contact, otp);
      setSignupToken(res.signupToken);
      if (isEmail(contact)) setEmail(contact);
      else setPhone(contact);
      setStep('profile');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Invalid OTP');
    }
  };

  const submitProfile = async () => {
    setError(null);
    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    if (!inviteToken && !acceptedTerms) {
      setError('Please accept the terms and privacy policy');
      return;
    }

    try {
      if (inviteToken) {
        const res = await apiRegisterAssistant({
          inviteToken,
          phone: phone.replace(/\s/g, ''),
          code: otp || (isDev ? '123456' : ''),
          password,
          name: name || invite?.name || 'Assistant',
        });
        finish(res.home ?? roleHome(res.user.role));
        return;
      }

      if (accountType === 'doctor') {
        if (!clinicName.trim() || !specialty.trim()) {
          setError('Clinic name and specialty are required');
          return;
        }
        const doctorEmail = email || (isEmail(contact) ? contact : '');
        const doctorPhone = phone || (isEmail(contact) ? '' : contact.replace(/\s/g, ''));
        if (!doctorEmail) {
          setError('Add your email below — required for doctor accounts');
          return;
        }
        if (!/^01\d{9}$/.test(doctorPhone)) {
          setError('Add your mobile number below — required for OTP sign-in');
          return;
        }
        const res = await apiRegisterDoctor({
          signupToken,
          name,
          email: email || (isEmail(contact) ? contact : undefined),
          phone: phone || (isEmail(contact) ? undefined : contact.replace(/\s/g, '')),
          password,
          clinicName,
          specialty,
          bmdc: bmdc || undefined,
        });
        finish(res.home ?? '/app/dashboard', { showDoctorTour: true });
      } else {
        const patientPhone = phone || (isEmail(contact) ? '' : contact.replace(/\s/g, ''));
        if (!/^01\d{9}$/.test(patientPhone)) {
          setError('A valid Bangladesh mobile number is required');
          return;
        }
        const res = await apiRegisterPatient({
          signupToken,
          name,
          email: email || (isEmail(contact) ? contact : undefined),
          phone: phone || (isEmail(contact) ? undefined : contact.replace(/\s/g, '')),
          password,
          age: Number(age),
          sex,
          blood,
        });
        finish(res.home ?? '/patient/desktop');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Registration failed');
    }
  };

  const stepIndex = ['type', 'phone', 'otp', 'profile', 'done'].indexOf(step);

  return (
    <div className="auth-stage">
      <aside className="auth-aside">
        <Link className="auth-brand" to="/">
          <div className="logo">C</div>
          <div>
            <div className="bn-name">Connected Care</div>
            <div className="bn-sub">Create your account</div>
          </div>
        </Link>
        <div className="auth-aside-body">
          <h2>
            Join <span className="accent">Connected Care</span>
          </h2>
          <p>
            {inviteToken
              ? `You've been invited by ${invite?.doctorName ?? 'a doctor'} to join as an assistant.`
              : 'Register as a doctor to run your clinic, or as a patient to manage your health record.'}
          </p>
          {!inviteToken && (
            <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>
              Assistants can only join via a doctor&apos;s invitation link.
            </p>
          )}
        </div>
      </aside>

      <main className="auth-main">
        <div className="auth-card" style={{ maxWidth: 480 }}>
          <div className="reg-progress" style={{ display: 'flex', gap: 6, marginBottom: 24 }}>
            {(inviteToken ? ['phone', 'otp', 'profile'] : ['type', 'phone', 'otp', 'profile']).map((s, i) => (
              <div
                key={s}
                style={{
                  flex: 1,
                  height: 4,
                  borderRadius: 4,
                  background: i <= stepIndex - (inviteToken ? 1 : 0) ? 'var(--color-primary)' : 'var(--color-border)',
                }}
              />
            ))}
          </div>

          {step === 'type' && !inviteToken && (
            <>
              <h1>Create account</h1>
              <p className="lede">What best describes you?</p>
              <div className="role-grid" style={{ margin: '24px 0' }}>
                <button
                  type="button"
                  className={`role-opt${accountType === 'patient' ? ' on' : ''}`}
                  onClick={() => setAccountType('patient')}
                >
                  <div className="pic" style={{ background: 'var(--tint-pink)', color: '#8a3556' }}>
                    <User size={20} />
                  </div>
                  <div className="rl">Patient</div>
                </button>
                <button
                  type="button"
                  className={`role-opt${accountType === 'doctor' ? ' on' : ''}`}
                  onClick={() => setAccountType('doctor')}
                >
                  <div className="pic" style={{ background: 'var(--tint-blue)', color: '#2563A8' }}>
                    <Stethoscope size={20} />
                  </div>
                  <div className="rl">Doctor / Clinic</div>
                </button>
              </div>
              <div className="mcard" style={{ padding: 14, marginBottom: 20, display: 'flex', gap: 12, alignItems: 'center' }}>
                <UserPlus size={20} style={{ color: 'var(--color-muted)' }} />
                <p style={{ margin: 0, fontSize: 13, color: 'var(--color-muted)' }}>
                  Clinic assistants must use an invite link from their doctor — not public signup.
                </p>
              </div>
              <button type="button" className="btn btn-primary btn-lg auth-submit" onClick={() => setStep('phone')}>
                Continue
              </button>
              <div className="auth-foot">
                Already have an account? <Link to="/login">Sign in</Link>
              </div>
            </>
          )}

          {step === 'phone' && (
            <>
              <button type="button" className="auth-back" onClick={() => setStep(inviteToken ? 'phone' : 'type')}>
                <ChevronLeft size={18} /> Back
              </button>
              <h1>{inviteToken ? 'Confirm your phone' : 'Mobile or email'}</h1>
              <p className="lede">We&apos;ll verify with a one-time code.</p>
              <div className="auth-field">
                <label>{inviteToken ? 'Phone' : 'Mobile number or email'}</label>
                {inviteToken ? (
                  <div className="auth-phone-row">
                    <span className="auth-phone-code">🇧🇩 +88</span>
                    <input className="input" type="tel" value={phone} disabled placeholder="01XXXXXXXXX" />
                  </div>
                ) : (
                  <div className="auth-input-wrap">
                    {contact.includes('@') ? <Mail size={18} /> : <Phone size={18} />}
                    <input
                      className="input"
                      type="text"
                      value={contact}
                      placeholder="01XXXXXXXXX or you@email.com"
                      onChange={(e) => setContact(e.target.value)}
                    />
                  </div>
                )}
              </div>
              {error && <p className="auth-error">{error}</p>}
              <button type="button" className="btn btn-primary btn-lg auth-submit" onClick={() => void sendOtp()}>
                Send verification code
              </button>
            </>
          )}

          {step === 'otp' && (
            <>
              <button type="button" className="auth-back" onClick={() => setStep('phone')}>
                <ChevronLeft size={18} /> Back
              </button>
              <h1>Enter code</h1>
              <p className="lede">
                Sent to {inviteToken ? `+88 ${phone}` : contact.includes('@') ? contact : `+88 ${contact}`}
              </p>
              <input
                className="input"
                placeholder="6-digit code"
                value={otp}
                maxLength={6}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
              />
              {error && <p className="auth-error">{error}</p>}
              <button type="button" className="btn btn-primary btn-lg auth-submit" style={{ marginTop: 16 }} onClick={() => void verifyOtp()}>
                Verify
              </button>
              <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 12 }} onClick={() => void sendOtp()}>
                <RefreshCw size={14} /> Resend code
              </button>
              {isDev && <p className="muted" style={{ fontSize: 12 }}>Demo OTP: 123456</p>}
            </>
          )}

          {step === 'profile' && (
            <>
              <h1>Your details</h1>
              <p className="lede">Almost done — set up your profile and password.</p>

              <div className="auth-field">
                <label>Full name</label>
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Md. Karim Hassan" />
              </div>

              {!inviteToken && (
                <div className="grid-2" style={{ gap: 12 }}>
                  <div className="auth-field">
                    <label>Mobile number {accountType === 'doctor' ? '(required)' : ''}</label>
                    <input
                      className="input"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      disabled={!isEmail(contact) && !!contact}
                    />
                    {isEmail(contact) && accountType === 'doctor' && (
                      <p className="muted" style={{ fontSize: 12, margin: '6px 0 0' }}>
                        Used for OTP sign-in and patient SMS alerts.
                      </p>
                    )}
                  </div>
                  <div className="auth-field">
                    <label>Email {accountType === 'doctor' ? '(required)' : '(optional)'}</label>
                    <input
                      className="input"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@email.com"
                      disabled={isEmail(contact) && !!contact}
                    />
                    {!isEmail(contact) && accountType === 'patient' && (
                      <p className="muted" style={{ fontSize: 12, margin: '6px 0 0' }}>
                        Optional — for appointment reminders and receipts.
                      </p>
                    )}
                    {!isEmail(contact) && accountType === 'doctor' && (
                      <p className="muted" style={{ fontSize: 12, margin: '6px 0 0' }}>
                        Used for billing and prescription copies.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {accountType === 'doctor' && !inviteToken && (
                <>
                  <div className="auth-field">
                    <label>Clinic / organization name</label>
                    <div className="auth-input-wrap">
                      <Building2 size={18} />
                      <input className="input" value={clinicName} onChange={(e) => setClinicName(e.target.value)} placeholder="Popular Diagnostics" />
                    </div>
                  </div>
                  <div className="grid-2" style={{ gap: 12 }}>
                    <div className="auth-field">
                      <label>Specialty</label>
                      <select className="input" value={specialty} onChange={(e) => setSpecialty(e.target.value)}>
                        <option value="">Select specialty…</option>
                        {MEDICAL_SPECIALTIES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                    <div className="auth-field">
                      <label>BMDC (optional)</label>
                      <input className="input" value={bmdc} onChange={(e) => setBmdc(e.target.value)} />
                    </div>
                  </div>
                </>
              )}

              {accountType === 'patient' && !inviteToken && (
                <div className="grid-3-reg">
                  <div className="auth-field">
                    <label>Age</label>
                    <input className="input" type="number" value={age} onChange={(e) => setAge(e.target.value)} />
                  </div>
                  <div className="auth-field">
                    <label>Sex</label>
                    <select className="input" value={sex} onChange={(e) => setSex(e.target.value)}>
                      <option value="M">M</option>
                      <option value="F">F</option>
                    </select>
                  </div>
                  <div className="auth-field">
                    <label>Blood</label>
                    <select className="input" value={blood} onChange={(e) => setBlood(e.target.value)}>
                      {BLOOD_GROUPS.map((g) => (
                        <option key={g} value={g}>{g}</option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div className="auth-field">
                <label>Password</label>
                <div className="auth-input-wrap">
                  <Lock size={18} />
                  <input className="input" type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} />
                  <button type="button" className="auth-eye" onClick={() => setShowPassword((v) => !v)} tabIndex={-1} aria-label={showPassword ? 'Hide password' : 'Show password'}>
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>
              <div className="auth-field">
                <label>Confirm password</label>
                <div className="auth-input-wrap">
                  <input className="input" type={showConfirm ? 'text' : 'password'} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
                  <button type="button" className="auth-eye" onClick={() => setShowConfirm((v) => !v)} tabIndex={-1} aria-label={showConfirm ? 'Hide password' : 'Show password'}>
                    {showConfirm ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>
              {password && (
                <p className="muted" style={{ fontSize: 12, marginTop: -8 }}>
                  Password strength: {passwordStrength(password).label}
                </p>
              )}

              {!inviteToken && (
                <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 13, marginBottom: 12 }}>
                  <input type="checkbox" checked={acceptedTerms} onChange={(e) => setAcceptedTerms(e.target.checked)} style={{ marginTop: 3 }} />
                  <span>
                    I agree to the{' '}
                    <Link to="/site">Terms of Service</Link> and{' '}
                    <Link to="/site">Privacy Policy</Link>.
                  </span>
                </label>
              )}

              {accountType === 'doctor' && !inviteToken && (
                <p className="muted" style={{ fontSize: 12, marginBottom: 12 }}>
                  14-day trial included. Subscribe via SSL Commerz before trial ends.
                </p>
              )}

              {error && <p className="auth-error">{error}</p>}
              <button type="button" className="btn btn-primary btn-lg auth-submit" onClick={() => void submitProfile()}>
                Create account
              </button>
            </>
          )}

          {step === 'done' && (
            <div className="auth-done" style={{ textAlign: 'center', padding: 40 }}>
              <h1>Welcome to Connected Care</h1>
              <p className="lede">Your account is ready.</p>
              {pendingTour && (
                <p className="muted" style={{ fontSize: 14, marginTop: 8 }}>
                  A short guided tour will open on your doctor dashboard.
                </p>
              )}
              <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>
                Redirecting in {redirectIn}s…
              </p>
              <button type="button" className="btn btn-primary" style={{ marginTop: 16 }} onClick={() => navigate(homePath)}>
                {homePath.startsWith('/app')
                  ? 'Open doctor portal'
                  : homePath.startsWith('/desk')
                    ? 'Open assistant desk'
                    : homePath.startsWith('/patient')
                      ? 'Open patient portal'
                      : 'Continue'}
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
