import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import {
  ApiError,
  apiRegisterPatient,
  apiRegisterSendOtp,
  apiRegisterVerifyOtp,
  checkApiReachable,
  isPatientSession,
} from '@/lib/api';

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'] as const;
type Step = 'phone' | 'otp' | 'profile' | 'done';

export function RegisterPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [signupToken, setSignupToken] = useState('');
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [sex, setSex] = useState('M');
  const [blood, setBlood] = useState('B+');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [serverOk, setServerOk] = useState<boolean | null>(null);

  useEffect(() => {
    if (isPatientSession()) navigate('/patient/desktop', { replace: true });
  }, [navigate]);

  useEffect(() => {
    void checkApiReachable().then(setServerOk);
  }, []);

  const normalizedPhone = phone.replace(/\D/g, '');

  const sendOtp = async () => {
    setError(null);
    if (!/^01\d{9}$/.test(normalizedPhone)) {
      setError('Enter a valid Bangladesh mobile number (01XXXXXXXXX).');
      return;
    }
    setBusy(true);
    try {
      await apiRegisterSendOtp(normalizedPhone);
      setStep('otp');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not send verification code.');
    } finally {
      setBusy(false);
    }
  };

  const verifyOtp = async () => {
    setError(null);
    if (otp.length < 6) {
      setError('Enter the 6-digit code from SMS.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRegisterVerifyOtp(normalizedPhone, otp);
      setSignupToken(res.signupToken);
      setStep('profile');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Invalid verification code.');
    } finally {
      setBusy(false);
    }
  };

  const submitProfile = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Enter your full name.');
      return;
    }
    const ageNum = Number(age);
    if (!ageNum || ageNum < 1 || ageNum > 120) {
      setError('Enter a valid age.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!acceptedTerms) {
      setError('Please accept the terms to create your account.');
      return;
    }
    setBusy(true);
    try {
      await apiRegisterPatient({
        signupToken,
        name: name.trim(),
        phone: normalizedPhone,
        password,
        age: ageNum,
        sex,
        blood,
      });
      setStep('done');
      setTimeout(() => navigate('/patient/desktop', { replace: true }), 1200);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Registration failed.');
    } finally {
      setBusy(false);
    }
  };

  const titles: Record<Step, { h: string; p: string }> = {
    phone: { h: 'Create account', p: 'Register with your mobile number. We will send a verification code by SMS.' },
    otp: { h: 'Verify mobile', p: `Enter the code sent to +88 ${normalizedPhone}.` },
    profile: { h: 'Your profile', p: 'Add your details and choose a password for sign-in.' },
    done: { h: 'Welcome!', p: 'Your patient account is ready.' },
  };

  return (
    <div className="pa-login">
      <div className="pa-login-hero">
        <div className="pa-login-brand">
          <div className="pa-login-logo">C</div>
          <div>
            <div className="pa-login-brand-name">Connected Care</div>
            <div className="pa-login-brand-sub">New patient account</div>
          </div>
        </div>
        <h1>{titles[step].h}</h1>
        <p>{titles[step].p}</p>
      </div>

      <div className="pa-login-sheet">
        {serverOk === false && (
          <div className="pa-banner warn" role="alert">
            Cannot reach the server. Check your internet connection and try again.
          </div>
        )}

        {step === 'phone' && (
          <>
            <div className="pa-field">
              <label htmlFor="reg-phone">Mobile number</label>
              <div className="pa-phone-row">
                <span className="pa-phone-code" aria-hidden="true">+88</span>
                <input
                  id="reg-phone"
                  className="pa-input"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="01XXXXXXXXX"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/[^\d]/g, ''))}
                />
              </div>
            </div>
            {error && <p className="pa-error" role="alert">{error}</p>}
            <button type="button" className="btn btn-primary btn-lg pa-submit" disabled={busy} onClick={() => void sendOtp()}>
              {busy ? 'Sending code…' : 'Send verification code'}
            </button>
            <p className="pa-auth-foot">
              Already have an account? <Link to="/login">Sign in</Link>
            </p>
          </>
        )}

        {step === 'otp' && (
          <>
            <button type="button" className="pa-back" onClick={() => { setStep('phone'); setError(null); }}>
              ← Change number
            </button>
            <div className="pa-field">
              <label htmlFor="reg-otp">Verification code</label>
              <input
                id="reg-otp"
                className="pa-input pa-otp"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="000000"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
              />
            </div>
            {error && <p className="pa-error" role="alert">{error}</p>}
            <button type="button" className="btn btn-primary btn-lg pa-submit" disabled={busy || otp.length < 6} onClick={() => void verifyOtp()}>
              {busy ? 'Verifying…' : 'Continue'}
            </button>
            <button type="button" className="btn btn-ghost pa-submit" style={{ marginTop: 8 }} disabled={busy} onClick={() => void sendOtp()}>
              Resend code
            </button>
          </>
        )}

        {step === 'profile' && (
          <form onSubmit={submitProfile} noValidate>
            <div className="pa-field">
              <label htmlFor="reg-name">Full name</label>
              <input id="reg-name" className="pa-input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
            </div>
            <div className="pa-field-row">
              <div className="pa-field">
                <label htmlFor="reg-age">Age</label>
                <input id="reg-age" className="pa-input" inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value.replace(/\D/g, ''))} />
              </div>
              <div className="pa-field">
                <label htmlFor="reg-sex">Sex</label>
                <select id="reg-sex" className="pa-input" value={sex} onChange={(e) => setSex(e.target.value)}>
                  <option value="M">Male</option>
                  <option value="F">Female</option>
                  <option value="O">Other</option>
                </select>
              </div>
            </div>
            <div className="pa-field">
              <label htmlFor="reg-blood">Blood group</label>
              <select id="reg-blood" className="pa-input" value={blood} onChange={(e) => setBlood(e.target.value)}>
                {BLOOD_GROUPS.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>
            <div className="pa-field">
              <label htmlFor="reg-password">Password</label>
              <div className="pa-password-row">
                <input
                  id="reg-password"
                  className="pa-input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button type="button" className="pa-eye" onClick={() => setShowPassword((v) => !v)} tabIndex={-1} aria-label="Toggle password">
                  <Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} />
                </button>
              </div>
            </div>
            <div className="pa-field">
              <label htmlFor="reg-confirm">Confirm password</label>
              <input id="reg-confirm" className="pa-input" type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
            </div>
            <label className="pa-check">
              <input type="checkbox" checked={acceptedTerms} onChange={(e) => setAcceptedTerms(e.target.checked)} />
              <span>I agree to the terms of service and privacy policy.</span>
            </label>
            {error && <p className="pa-error" role="alert">{error}</p>}
            <button type="submit" className="btn btn-primary btn-lg pa-submit" disabled={busy}>
              {busy ? 'Creating account…' : 'Create account'}
            </button>
          </form>
        )}

        {step === 'done' && (
          <div className="pa-done">
            <div className="pa-done-ring on">
              <Icon name="check" size={28} />
            </div>
            <p className="muted" style={{ textAlign: 'center' }}>Redirecting to your portal…</p>
          </div>
        )}
      </div>
    </div>
  );
}
