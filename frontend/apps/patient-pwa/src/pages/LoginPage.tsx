import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { Icon } from '@/components/Icon';
import { apiComplete2fa, apiLogin, apiPnvLogin, checkApiReachable, isPatientSession } from '@/lib/api';
import { fetchPnvStatus, nativePnvVerify, type PnvStatus } from '@/lib/fpnv';
import { clearSession, getSession } from '@/lib/session';

const isDev = import.meta.env.DEV;

type AccountOption = { userId: string; role: string; label: string; name: string; organizationName: string };

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const sessionExpired = searchParams.get('session') === 'expired';

  const [step, setStep] = useState<'login' | 'pick-account' | '2fa' | 'done'>('login');
  const [contact, setContact] = useState(isDev ? '01710000005' : '');
  const [password, setPassword] = useState(isDev ? 'demo1234' : '');
  const [otp, setOtp] = useState('');
  const [challengeToken, setChallengeToken] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string | undefined>();
  const [doneProgress, setDoneProgress] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [pnvStatus, setPnvStatus] = useState<PnvStatus | null>(null);
  const [pnvLoading, setPnvLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [serverOk, setServerOk] = useState<boolean | null>(null);
  const isAndroidNative = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

  useEffect(() => {
    if (searchParams.get('logout') === '1') {
      clearSession();
      navigate('/login', { replace: true });
      return;
    }
    if (isPatientSession()) {
      navigate('/patient/desktop', { replace: true });
    }
  }, [searchParams, navigate]);

  useEffect(() => {
    void fetchPnvStatus().then(setPnvStatus).catch(() => setPnvStatus(null));
    void checkApiReachable().then(setServerOk);
  }, []);

  const finishLogin = (role: string) => {
    if (role !== 'patient') {
      clearSession();
      setError('This app is for patient accounts only. Sign in with a patient profile.');
      return;
    }
    setStep('done');
    requestAnimationFrame(() => setDoneProgress(true));
    setTimeout(() => navigate('/patient/desktop', { replace: true }), 900);
  };

  const handlePasswordLogin = async (userId?: string) => {
    setError(null);
    const trimmed = contact.trim();
    if (!trimmed || !password) {
      setError('Enter your mobile number and password.');
      return;
    }
    setSubmitting(true);
    const pickedId = userId ?? selectedUserId;
    try {
      const res = await apiLogin(trimmed, password, pickedId, 'patient');
      if ('requires2fa' in res && res.requires2fa) {
        setChallengeToken(res.challengeToken);
        setOtp('');
        setStep('2fa');
        return;
      }
      if ('accessToken' in res) {
        finishLogin(res.user.role);
      }
    } catch (e) {
      const err = e as { status?: number; code?: string; accounts?: AccountOption[]; message?: string };
      if (err.status === 409 && err.code === 'MULTIPLE_ACCOUNTS' && err.accounts?.length) {
        const patientAccounts = err.accounts.filter((a) => a.role === 'patient');
        if (patientAccounts.length === 1) {
          await handlePasswordLogin(patientAccounts[0].userId);
          return;
        }
        setAccounts(patientAccounts.length ? patientAccounts : err.accounts);
        setStep('pick-account');
        return;
      }
      setError(err.message ?? 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePnvLogin = async (userId?: string) => {
    setError(null);
    setPnvLoading(true);
    try {
      const verified = await nativePnvVerify();
      if (!verified?.token) {
        setError('Carrier verification needs a supported SIM on this Android device.');
        return;
      }
      const pickedId = userId ?? selectedUserId;
      const res = await apiPnvLogin(verified.token, 'patient', undefined, pickedId);
      if ('requires2fa' in res && res.requires2fa) {
        setChallengeToken(res.challengeToken);
        setOtp('');
        setStep('2fa');
        return;
      }
      if ('accessToken' in res) {
        finishLogin(res.user.role);
      }
    } catch (e) {
      const err = e as { status?: number; code?: string; accounts?: AccountOption[]; message?: string };
      if (err.status === 409 && err.code === 'MULTIPLE_ACCOUNTS' && err.accounts?.length) {
        const patientAccounts = err.accounts.filter((a) => a.role === 'patient');
        setAccounts(patientAccounts.length ? patientAccounts : err.accounts);
        setStep('pick-account');
        return;
      }
      setError(err.message ?? 'Carrier verification failed');
    } finally {
      setPnvLoading(false);
    }
  };

  const onLoginSubmit = (e: FormEvent) => {
    e.preventDefault();
    void handlePasswordLogin();
  };

  const existingSession = getSession();

  return (
    <div className="pa-login">
      <div className="pa-login-hero">
        <div className="pa-login-brand">
          <div className="pa-login-logo">C</div>
          <div>
            <div className="pa-login-brand-name">Connected Care</div>
            <div className="pa-login-brand-sub">Patient portal</div>
          </div>
        </div>

        {step === 'login' && (
          <>
            <h1>Welcome back</h1>
            <p>Sign in with your mobile number to manage medicines, appointments, and records.</p>
          </>
        )}
        {step === '2fa' && (
          <>
            <h1>Two-step verification</h1>
            <p>Enter the 6-digit code from your authenticator app.</p>
          </>
        )}
        {step === 'pick-account' && (
          <>
            <h1>Choose profile</h1>
            <p>This number is linked to more than one patient account.</p>
          </>
        )}
        {step === 'done' && (
          <>
            <h1>All set</h1>
            <p>Opening your health portal…</p>
          </>
        )}
      </div>

      <div className="pa-login-sheet">
        {serverOk === false && (
          <div className="pa-banner warn" role="alert">
            Cannot reach the server. Check your internet connection and try again.
          </div>
        )}

        {sessionExpired && (
          <div className="pa-banner warn">Your session expired. Please sign in again.</div>
        )}

        {existingSession?.user && step === 'login' && searchParams.get('logout') !== '1' && (
          <div className="pa-banner info">
            Signed in as <b>{existingSession.user.name}</b>.{' '}
            <button type="button" className="pa-back" style={{ margin: 0, display: 'inline' }} onClick={() => navigate('/patient/desktop')}>
              Continue
            </button>
          </div>
        )}

        {step === 'login' && (
          <form onSubmit={onLoginSubmit} noValidate>
            <div className="pa-field">
              <label htmlFor="login-contact">Mobile number</label>
              <div className="pa-phone-row">
                <span className="pa-phone-code" aria-hidden="true">+88</span>
                <input
                  id="login-contact"
                  className="pa-input"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="01XXXXXXXXX"
                  value={contact}
                  onChange={(e) => setContact(e.target.value.replace(/[^\d]/g, ''))}
                />
              </div>
            </div>

            <div className="pa-field">
              <label htmlFor="login-password">Password</label>
              <div className="pa-password-row">
                <input
                  id="login-password"
                  className="pa-input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="pa-eye"
                  onClick={() => setShowPassword((v) => !v)}
                  tabIndex={-1}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  <Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} />
                </button>
              </div>
              <p className="pa-forgot">
                <Link to="/forgot-password">Forgot password?</Link>
              </p>
            </div>

            {error && <p className="pa-error" role="alert">{error}</p>}

            <button
              type="submit"
              className="btn btn-primary btn-lg pa-submit"
              disabled={submitting || pnvLoading}
            >
              {submitting ? 'Signing in…' : 'Sign in'}
            </button>

            {pnvStatus?.enabled && isAndroidNative && (
              <>
                <div className="pa-divider">or</div>
                <button
                  type="button"
                  className="btn btn-soft btn-lg pa-pnv-btn"
                  disabled={pnvLoading || submitting}
                  onClick={() => void handlePnvLogin()}
                >
                  <Icon name="shield" size={17} />
                  {pnvLoading ? 'Verifying…' : 'Sign in with carrier'}
                </button>
              </>
            )}

            {isDev && (
              <p className="muted" style={{ fontSize: 12, marginTop: 14, textAlign: 'center' }}>
                Demo: 01710000005 / demo1234
              </p>
            )}

            <p className="pa-auth-foot">
              New here? <Link to="/register">Create a patient account</Link>
            </p>
          </form>
        )}

        {step === '2fa' && (
          <>
            <button type="button" className="pa-back" onClick={() => setStep('login')}>
              ← Back
            </button>
            <div className="pa-field">
              <label htmlFor="login-otp">Authenticator code</label>
              <input
                id="login-otp"
                className="pa-input pa-otp"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="000000"
                value={otp}
                maxLength={6}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
              />
            </div>
            {error && <p className="pa-error" role="alert">{error}</p>}
            <button
              type="button"
              className="btn btn-primary btn-lg pa-submit"
              disabled={otp.length !== 6}
              onClick={() => void (async () => {
                setError(null);
                try {
                  const res = await apiComplete2fa(challengeToken, otp);
                  finishLogin(res.user.role);
                } catch (e) {
                  setError(e instanceof Error ? e.message : 'Invalid code');
                }
              })()}
            >
              Verify &amp; continue
            </button>
          </>
        )}

        {step === 'pick-account' && (
          <>
            <div style={{ display: 'grid', gap: 8, marginBottom: 16 }}>
              {accounts.map((a) => (
                <button
                  key={a.userId}
                  type="button"
                  className={`pa-account${selectedUserId === a.userId ? ' on' : ''}`}
                  onClick={() => setSelectedUserId(a.userId)}
                >
                  <div className="pa-account-name">{a.label}</div>
                  <div className="pa-account-meta">{a.name}</div>
                </button>
              ))}
            </div>
            {error && <p className="pa-error" role="alert">{error}</p>}
            <button
              type="button"
              className="btn btn-primary btn-lg pa-submit"
              disabled={!selectedUserId || submitting}
              onClick={() => void handlePasswordLogin(selectedUserId)}
            >
              Continue
            </button>
          </>
        )}

        {step === 'done' && (
          <div className="pa-done">
            <div className={`pa-done-ring${doneProgress ? ' on' : ''}`}>
              <Icon name="check" size={28} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
