import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { Icon } from '@/components/Icon';
import { apiComplete2fa, apiLogin, apiPnvLogin, isPatientSession } from '@/lib/api';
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
  const isAndroidNative = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

  useEffect(() => {
    if (searchParams.get('logout') === '1') {
      clearSession();
      navigate('/login', { replace: true });
      return;
    }
    if (isPatientSession()) {
      navigate('/', { replace: true });
    }
  }, [searchParams, navigate]);

  useEffect(() => {
    void fetchPnvStatus().then(setPnvStatus).catch(() => setPnvStatus(null));
  }, []);

  const finishLogin = (role: string) => {
    if (role !== 'patient') {
      clearSession();
      setError('This app is for patient accounts only. Sign in with a patient profile.');
      return;
    }
    setStep('done');
    requestAnimationFrame(() => setDoneProgress(true));
    setTimeout(() => navigate('/', { replace: true }), 900);
  };

  const handlePasswordLogin = async (userId?: string) => {
    setError(null);
    const pickedId = userId ?? selectedUserId;
    try {
      const res = await apiLogin(contact, password, pickedId, 'patient');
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
    }
  };

  const handlePnvLogin = async (userId?: string) => {
    setError(null);
    setPnvLoading(true);
    try {
      const verified = await nativePnvVerify();
      if (!verified?.token) {
        setError('Firebase carrier verification is only available in the Android app with a supported SIM.');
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

  const existingSession = getSession();

  return (
    <div className="auth-page" style={{ background: '#13122A' }}>
      <div className="auth-page-brand">
        <div className="logo">C</div>
        <div>
          <div className="bn-name" style={{ color: '#fff' }}>Connected Care</div>
          <div className="bn-sub" style={{ color: '#A9AEC9' }}>Patient portal</div>
        </div>
      </div>

      <div className="auth-card-panel">
        {sessionExpired && (
          <div className="auth-banner warn" style={{ marginBottom: 16 }}>
            Your session expired. Please sign in again.
          </div>
        )}

        {existingSession?.user && step === 'login' && searchParams.get('logout') !== '1' && (
          <div className="auth-banner info" style={{ marginBottom: 16 }}>
            Signed in as <b>{existingSession.user.name}</b>.{' '}
            <button type="button" className="auth-link-btn" onClick={() => navigate('/')}>
              Continue
            </button>
          </div>
        )}

        {step === 'login' && (
          <>
            <h1 style={{ color: 'var(--color-heading)' }}>Sign in</h1>
            <p className="lede">Enter your mobile number and password.</p>

            <div className="auth-field">
              <label htmlFor="login-contact">Mobile number</label>
              <div className="auth-input-wrap phone">
                <span className="phone-prefix">+88</span>
                <input
                  id="login-contact"
                  className="input"
                  type="tel"
                  inputMode="tel"
                  placeholder="01XXXXXXXXX"
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                />
              </div>
            </div>

            <div className="auth-field">
              <label htmlFor="login-password">Password</label>
              <div className="auth-input-wrap">
                <input
                  id="login-password"
                  className="input"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{ paddingRight: 40 }}
                />
                <button
                  type="button"
                  className="auth-eye"
                  onClick={() => setShowPassword((v) => !v)}
                  tabIndex={-1}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  <Icon name={showPassword ? 'x' : 'shield'} size={17} />
                </button>
              </div>
            </div>

            {error && <p className="auth-error">{error}</p>}

            <button
              type="button"
              className="btn btn-primary btn-lg auth-submit"
              onClick={() => void handlePasswordLogin()}
            >
              Sign in
            </button>

            {pnvStatus?.enabled && isAndroidNative && (
              <>
                <div className="auth-divider">or</div>
                <button
                  type="button"
                  className="btn btn-soft btn-lg auth-submit"
                  disabled={pnvLoading}
                  onClick={() => void handlePnvLogin()}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
                >
                  <Icon name="shield" size={17} />
                  {pnvLoading ? 'Verifying with carrier…' : 'Verify with Firebase (carrier)'}
                </button>
              </>
            )}

            {isDev && (
              <p className="muted" style={{ fontSize: 12, marginTop: 16 }}>
                Demo patient: 01710000005 / demo1234
              </p>
            )}
          </>
        )}

        {step === '2fa' && (
          <>
            <button type="button" className="auth-link-btn auth-back" onClick={() => setStep('login')}>
              ← Back
            </button>
            <h1>Authenticator code</h1>
            <p className="lede">Enter the 6-digit code from your authenticator app.</p>
            <div className="auth-field">
              <input
                className="input"
                placeholder="123456"
                value={otp}
                maxLength={6}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
              />
            </div>
            {error && <p className="auth-error">{error}</p>}
            <button
              type="button"
              className="btn btn-primary btn-lg auth-submit"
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
            <h1>Choose a profile</h1>
            <p className="lede">This number has more than one patient profile.</p>
            <div style={{ display: 'grid', gap: 10, margin: '20px 0' }}>
              {accounts.map((a) => (
                <button
                  key={a.userId}
                  type="button"
                  className={`role-opt${selectedUserId === a.userId ? ' on' : ''}`}
                  style={{ width: '100%', textAlign: 'left' }}
                  onClick={() => setSelectedUserId(a.userId)}
                >
                  <div className="rl">{a.label}</div>
                  <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>{a.name}</div>
                </button>
              ))}
            </div>
            {error && <p className="auth-error">{error}</p>}
            <button
              type="button"
              className="btn btn-primary btn-lg auth-submit"
              disabled={!selectedUserId}
              onClick={() => void handlePasswordLogin(selectedUserId)}
            >
              Continue
            </button>
          </>
        )}

        {step === 'done' && (
          <div className="auth-done">
            <div className={`auth-done-ring${doneProgress ? ' on' : ''}`}>
              <Icon name="shield" size={32} />
            </div>
            <h1>Welcome back</h1>
            <p className="lede">Opening your health portal…</p>
          </div>
        )}
      </div>
    </div>
  );
}
