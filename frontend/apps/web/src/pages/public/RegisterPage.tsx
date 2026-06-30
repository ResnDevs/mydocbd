import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  apiGetInvite,
  apiRegisterAssistant,
  apiRegisterDoctor,
  apiRegisterPatient,
  apiRegisterSendOtp,
  apiRegisterVerifyOtp,
  apiRegisterVerifyPnv,
  roleHome,
} from '../../lib/api';
import { isAndroidApp, withAndroidAppQuery } from '../../lib/android-app';
import { fetchPnvStatus, nativePnvVerify, normalizeBdPhone, type PnvStatus } from '../../lib/fpnv';
import { Building2, ChevronLeft, Eye, EyeOff, Lock, Mail, Phone, RefreshCw, Stethoscope, User, UserPlus } from 'lucide-react';
import { BLOOD_GROUPS, BD_DISTRICTS, MEDICAL_SPECIALTIES, passwordStrength } from '../../lib/constants';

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
    email?: string | null;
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
  const [customSpecialty, setCustomSpecialty] = useState('');
  const [bmdc, setBmdc] = useState('');
  const [doctorBlood, setDoctorBlood] = useState('B+');
  const [district, setDistrict] = useState('');
  const [area, setArea] = useState('');
  const [isBloodDonor, setIsBloodDonor] = useState(false);
  const [age, setAge] = useState('');
  const [sex, setSex] = useState('M');
  const [blood, setBlood] = useState('B+');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [homePath, setHomePath] = useState('/login');
  const [pendingTour, setPendingTour] = useState(false);
  const [redirectIn, setRedirectIn] = useState(3);
  const [pnvStatus, setPnvStatus] = useState<PnvStatus | null>(null);
  const [pnvLoading, setPnvLoading] = useState(false);
  const [pnvStatusMessage, setPnvStatusMessage] = useState<string | null>(null);
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpHint, setOtpHint] = useState<string | null>(null);
  const [otpChannel, setOtpChannel] = useState<string | null>(null);
  const isAndroidNative = isAndroidApp();

  useEffect(() => {
    void fetchPnvStatus().then(setPnvStatus).catch(() => setPnvStatus(null));
  }, []);

  useEffect(() => {
    if (!inviteToken) return;
    apiGetInvite(inviteToken)
      .then((data) => {
        setInvite(data);
        setName(data.name);
        if (data.phone && !data.email) setPhone(data.phone);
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
      navigate(isAndroidNative ? withAndroidAppQuery(homePath) : homePath);
      return;
    }
    const t = setTimeout(() => setRedirectIn((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [step, redirectIn, homePath, navigate, isAndroidNative]);

  const isEmail = (value: string) => value.includes('@');

  const sendOtp = async (normalizedContact?: string) => {
    setError(null);
    setOtpHint(null);
    const value = (normalizedContact ?? (inviteToken ? phone : contact)).trim();
    const normalized = isEmail(value) ? value.toLowerCase() : value.replace(/\s/g, '');
    if (!isEmail(normalized) && !/^01\d{9}$/.test(normalized)) {
      setError('Enter a valid mobile (01XXXXXXXXX) or email address');
      return false;
    }
    setOtpSending(true);
    try {
      const res = await apiRegisterSendOtp(normalized);
      if (!inviteToken) setContact(normalized);
      setOtpChannel(res.channel ?? null);
      if (res.debugOtp) {
        setOtpHint(res.debugOtp);
        setOtp(res.debugOtp);
      } else {
        setOtp('');
      }
      setStep('otp');
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send OTP');
      return false;
    } finally {
      setOtpSending(false);
    }
  };

  const skipToSms = async () => {
    setError(null);
    setPnvStatusMessage(null);
    const value = (inviteToken ? phone : contact).trim();
    const normalized = isEmail(value) ? value.toLowerCase() : value.replace(/\s/g, '');
    if (!isEmail(normalized) && !/^01\d{9}$/.test(normalized)) {
      setError('Enter a valid mobile (01XXXXXXXXX) or email address');
      return;
    }
    if (!inviteToken) setContact(normalized);
    setPnvStatusMessage('Sending SMS verification code…');
    const ok = await sendOtp(normalized);
    if (ok) setPnvStatusMessage(null);
  };

  const tryCarrierVerify = async (enteredContact: string): Promise<boolean> => {
    if (!isAndroidNative || !pnvStatus?.enabled || inviteToken) return false;
    if (isEmail(enteredContact)) return false;

    setPnvLoading(true);
    setError(null);
    setPnvStatusMessage(
      'Checking with your carrier… Watch for Google consent sheet. Mobile data required.',
    );
    try {
      const verified = await nativePnvVerify(pnvStatus);
      if (!verified?.token) {
        setPnvStatusMessage('Carrier verify unavailable — sending SMS code…');
        await sendOtp(enteredContact);
        setPnvStatusMessage('Carrier verify unavailable — SMS code sent');
        return false;
      }

      const simPhone = normalizeBdPhone(verified.phoneNumber);
      const res = await apiRegisterVerifyPnv(verified.token);
      setSignupToken(res.signupToken);
      setPhone(res.contact);
      setContact(res.contact);

      const entered = normalizeBdPhone(enteredContact);
      if (entered.length === 11 && simPhone.length === 11 && entered !== res.contact) {
        setError(null);
        /* API uses SIM-verified number; may differ from typed digits */
      }

      setPnvStatusMessage(null);
      setStep('profile');
      return true;
    } catch (e) {
      console.warn('[Register] carrier verify failed', e);
      setPnvStatusMessage('Carrier verify unavailable — sending SMS code…');
      await sendOtp(enteredContact);
      setPnvStatusMessage('Carrier verify unavailable — SMS code sent');
      return false;
    } finally {
      setPnvLoading(false);
    }
  };

  const continueVerification = async () => {
    setError(null);
    setPnvStatusMessage(null);
    const value = (inviteToken ? phone : contact).trim();
    const normalized = isEmail(value) ? value.toLowerCase() : value.replace(/\s/g, '');
    if (!isEmail(normalized) && !/^01\d{9}$/.test(normalized)) {
      setError('Enter a valid mobile (01XXXXXXXXX) or email address');
      return;
    }
    if (!inviteToken) setContact(normalized);

    const shouldTryPnv =
      isAndroidNative && pnvStatus?.enabled && !inviteToken && !isEmail(normalized);
    if (shouldTryPnv) {
      if (await tryCarrierVerify(normalized)) return;
      return;
    }
    await sendOtp(normalized);
  };

  const verifyOtp = async () => {
    setError(null);
    if (otp.length < 6) {
      setError('Enter the 6-digit verification code');
      return;
    }
    setOtpVerifying(true);
    try {
      if (inviteToken) {
        setStep('profile');
        return;
      }
      const res = await apiRegisterVerifyOtp(contact.replace(/\s/g, ''), otp);
      setSignupToken(res.signupToken);
      if (isEmail(contact)) setEmail(contact);
      else setPhone(contact);
      setStep('profile');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Invalid OTP');
    } finally {
      setOtpVerifying(false);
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
        if (isBloodDonor) {
          if (!doctorBlood) {
            setError('Blood group is required for donors');
            return;
          }
          if (!district.trim() || !area.trim()) {
            setError('District and area are required for blood donors');
            return;
          }
        }
        const res = await apiRegisterAssistant({
          inviteToken,
          phone: phone.replace(/\s/g, ''),
          code: otp || (isDev ? '123456' : ''),
          password,
          name: name || invite?.name || 'Assistant',
          blood: isBloodDonor ? doctorBlood : undefined,
          district: isBloodDonor ? district : undefined,
          area: isBloodDonor ? area : undefined,
          isBloodDonor,
        });
        finish(res.home ?? roleHome(res.user.role));
        return;
      }

      if (accountType === 'doctor') {
        const resolvedSpecialty = specialty === 'Other' ? customSpecialty.trim() : specialty;
        if (!clinicName.trim() || !resolvedSpecialty) {
          setError('Clinic name and specialty are required');
          return;
        }
        if (!bmdc.trim()) {
          setError('BMDC registration number is required');
          return;
        }
        if (isBloodDonor) {
          if (!doctorBlood) {
            setError('Blood group is required for donors');
            return;
          }
          if (!district.trim() || !area.trim()) {
            setError('District and area are required for blood donors');
            return;
          }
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
          specialty: resolvedSpecialty,
          bmdc: bmdc.trim(),
          blood: isBloodDonor ? doctorBlood : undefined,
          district: isBloodDonor ? district : undefined,
          area: isBloodDonor ? area : undefined,
          isBloodDonor,
        });
        finish(res.home ?? '/app/dashboard', { showDoctorTour: true });
      } else {
        if (isBloodDonor && (!district.trim() || !area.trim())) {
          setError('District and area are required for blood donors');
          return;
        }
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
          district: isBloodDonor ? district : undefined,
          area: isBloodDonor ? area : undefined,
          isBloodDonor,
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
        {isAndroidNative ? (
          <div className="auth-mobile-brand">
            <div className="logo">C</div>
            Connected Care
          </div>
        ) : (
          <Link className="auth-mobile-brand" to="/">
            <div className="logo">C</div>
            Connected Care
          </Link>
        )}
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
                Already have an account? <Link to={withAndroidAppQuery('/login')}>Sign in</Link>
              </div>
            </>
          )}

          {step === 'phone' && (
            <>
              <button type="button" className="auth-back" onClick={() => setStep(inviteToken ? 'phone' : 'type')}>
                <ChevronLeft size={18} /> Back
              </button>
              <h1>{inviteToken ? (invite?.email ? 'Your mobile number' : 'Confirm your phone') : 'Mobile or email'}</h1>
              <p className="lede">
                {inviteToken && invite?.email
                  ? `Invited as ${invite.email}. Enter your Bangladesh mobile — we'll verify with a one-time code.`
                  : isAndroidNative && pnvStatus?.enabled && !inviteToken
                  ? 'Tap Continue — your carrier will confirm this phone (consent sheet). Must match the SIM in this device.'
                  : "We'll verify with a one-time code."}
              </p>
              {isAndroidNative && pnvStatus?.enabled && !inviteToken && !contact.includes('@') && (
                <div className="auth-banner info" style={{ marginBottom: 16 }}>
                  Checking with your carrier uses mobile data. Watch for a Google consent sheet, or use SMS code instead.
                </div>
              )}
              {pnvStatusMessage && (
                <div className="auth-banner info" style={{ marginBottom: 16 }}>
                  {pnvStatusMessage}
                </div>
              )}
              <div className="auth-field">
                <label>{inviteToken ? 'Phone' : 'Mobile number or email'}</label>
                {inviteToken && !invite?.email ? (
                  <div className="auth-phone-row">
                    <span className="auth-phone-code">🇧🇩 +88</span>
                    <input className="input" type="tel" value={phone} disabled placeholder="01XXXXXXXXX" />
                  </div>
                ) : inviteToken && invite?.email ? (
                  <div className="auth-phone-row">
                    <span className="auth-phone-code">🇧🇩 +88</span>
                    <input
                      className="input"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\s/g, ''))}
                      placeholder="01XXXXXXXXX"
                    />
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
              <button
                type="button"
                className="btn btn-primary btn-lg auth-submit"
                disabled={otpSending || pnvLoading}
                onClick={() => void continueVerification()}
              >
                {otpSending || pnvLoading ? 'Verifying…' : 'Continue'}
              </button>
              {isAndroidNative && pnvStatus?.enabled && !inviteToken && !contact.includes('@') && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ marginTop: 12 }}
                  disabled={otpSending || pnvLoading}
                  onClick={() => void skipToSms()}
                >
                  Use SMS code instead
                </button>
              )}
            </>
          )}

          {step === 'otp' && (
            <>
              <button type="button" className="auth-back" onClick={() => setStep('phone')}>
                <ChevronLeft size={18} /> Back
              </button>
              <h1>Enter code</h1>
              <p className="lede">
                {otpChannel === 'email'
                  ? `We emailed a code to ${contact}`
                  : `We texted a code to ${inviteToken ? `+88 ${phone}` : contact.includes('@') ? contact : `+88 ${contact}`}`}
              </p>
              {otpHint && (
                <div className="auth-banner info" style={{ marginBottom: 16 }}>
                  {otpChannel === 'sms' ? 'SMS gateway is in demo mode. ' : ''}
                  Your verification code: <b>{otpHint}</b>
                </div>
              )}
              {!otpHint && otpChannel === 'sms' && (
                <div className="auth-banner info" style={{ marginBottom: 16 }}>
                  SMS can take up to a minute. Tap resend if you don&apos;t receive a code.
                </div>
              )}
              <input
                className="input"
                placeholder="6-digit code"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={otp}
                maxLength={6}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
              />
              {error && <p className="auth-error">{error}</p>}
              <button
                type="button"
                className="btn btn-primary btn-lg auth-submit"
                style={{ marginTop: 16 }}
                disabled={otpVerifying || otp.length < 6}
                onClick={() => void verifyOtp()}
              >
                {otpVerifying ? 'Verifying…' : 'Verify'}
              </button>
              <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 12 }} disabled={otpSending || pnvLoading} onClick={() => void sendOtp()}>
                <RefreshCw size={14} /> {otpSending || pnvLoading ? 'Sending…' : 'Resend code'}
              </button>
              {isDev && !otpHint && <p className="muted" style={{ fontSize: 12 }}>Demo OTP: 123456</p>}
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
                    {specialty === 'Other' && (
                      <div className="auth-field">
                        <label>Your specialty</label>
                        <input
                          className="input"
                          value={customSpecialty}
                          onChange={(e) => setCustomSpecialty(e.target.value)}
                          placeholder="e.g. Sports Medicine"
                        />
                      </div>
                    )}
                    <div className="auth-field">
                      <label>BMDC registration (required)</label>
                      <input className="input" value={bmdc} onChange={(e) => setBmdc(e.target.value)} placeholder="A-12345" />
                    </div>
                  </div>
                  <div className="mcard" style={{ padding: 14, marginBottom: 12 }}>
                    <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                      <input
                        type="checkbox"
                        checked={isBloodDonor}
                        onChange={(e) => setIsBloodDonor(e.target.checked)}
                        style={{ marginTop: 3 }}
                      />
                      <span>
                        <strong>Register as blood donor</strong>
                        <span className="muted" style={{ display: 'block', fontSize: 12, marginTop: 2 }}>
                          Join the emergency donor directory
                        </span>
                      </span>
                    </label>
                    {isBloodDonor && (
                      <div className="grid-2" style={{ gap: 12, marginTop: 12 }}>
                        <div className="auth-field">
                          <label>Blood group</label>
                          <select className="input" value={doctorBlood} onChange={(e) => setDoctorBlood(e.target.value)}>
                            {BLOOD_GROUPS.map((g) => (
                              <option key={g} value={g}>{g}</option>
                            ))}
                          </select>
                        </div>
                        <div className="auth-field">
                          <label>District</label>
                          <select className="input" value={district} onChange={(e) => setDistrict(e.target.value)}>
                            <option value="">Select…</option>
                            {BD_DISTRICTS.map((d) => (
                              <option key={d} value={d}>{d}</option>
                            ))}
                          </select>
                        </div>
                        <div className="auth-field" style={{ gridColumn: '1 / -1' }}>
                          <label>Area / locality</label>
                          <input className="input" value={area} onChange={(e) => setArea(e.target.value)} placeholder="Dhanmondi, Mirpur…" />
                        </div>
                      </div>
                    )}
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

              {inviteToken && (
                <div className="mcard" style={{ padding: 14, marginBottom: 12 }}>
                  <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                    <input
                      type="checkbox"
                      checked={isBloodDonor}
                      onChange={(e) => setIsBloodDonor(e.target.checked)}
                      style={{ marginTop: 3 }}
                    />
                    <span>
                      <strong>Register as blood donor</strong>
                      <span className="muted" style={{ display: 'block', fontSize: 12, marginTop: 2 }}>
                        Join the emergency donor directory
                      </span>
                    </span>
                  </label>
                  {isBloodDonor && (
                    <div className="grid-2" style={{ gap: 12, marginTop: 12 }}>
                      <div className="auth-field">
                        <label>Blood group</label>
                        <select className="input" value={doctorBlood} onChange={(e) => setDoctorBlood(e.target.value)}>
                          {BLOOD_GROUPS.map((g) => (
                            <option key={g} value={g}>{g}</option>
                          ))}
                        </select>
                      </div>
                      <div className="auth-field">
                        <label>District</label>
                        <select className="input" value={district} onChange={(e) => setDistrict(e.target.value)}>
                          <option value="">Select…</option>
                          {BD_DISTRICTS.map((d) => (
                            <option key={d} value={d}>{d}</option>
                          ))}
                        </select>
                      </div>
                      <div className="auth-field" style={{ gridColumn: '1 / -1' }}>
                        <label>Area / locality</label>
                        <input className="input" value={area} onChange={(e) => setArea(e.target.value)} placeholder="Dhanmondi, Mirpur…" />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {accountType === 'patient' && !inviteToken && (
                <div className="mcard" style={{ padding: 14, marginBottom: 12 }}>
                  <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                    <input
                      type="checkbox"
                      checked={isBloodDonor}
                      onChange={(e) => setIsBloodDonor(e.target.checked)}
                      style={{ marginTop: 3 }}
                    />
                    <span>
                      <strong>Register as blood donor</strong>
                      <span className="muted" style={{ display: 'block', fontSize: 12, marginTop: 2 }}>
                        Help others find donors in emergencies
                      </span>
                    </span>
                  </label>
                  {isBloodDonor && (
                    <div className="grid-2" style={{ gap: 12, marginTop: 12 }}>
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
                  )}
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
              <button type="button" className="btn btn-primary" style={{ marginTop: 16 }} onClick={() => navigate(isAndroidNative ? withAndroidAppQuery(homePath) : homePath)}>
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

          {isAndroidNative && (step === 'type' || step === 'phone') && (
            <div className="android-blood-block">
              <div className="blood-label">Emergency blood support</div>
              <Link to={withAndroidAppQuery('/blood/knock-us')} className="btn btn-primary btn-lg btn-blood-emergency">
                Need blood? Knock us
              </Link>
              <Link to={withAndroidAppQuery('/blood/search')} className="btn btn-ghost">
                Emergency donor search
              </Link>
              <Link to={withAndroidAppQuery('/blood')} className="btn btn-ghost btn-sm">
                Blood support overview
              </Link>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
