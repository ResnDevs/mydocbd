import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  apiComplete2fa,
  apiLogin,
  apiMe,
  apiPnvLogin,
  apiSendOtp,
  apiVerifyOtp,
  clearApiToken,
  roleHome,
} from '../../lib/api';
import { fetchPnvStatus, nativePnvVerify, normalizeBdPhone, type PnvStatus } from '../../lib/fpnv';
import { isAndroidApp, withAndroidAppQuery, loginUrl } from '../../lib/android-app';
import {
  pickAccountForNext,
  portalLabel,
  portalRoleForPath,
  resolvePostLoginPath,
  roleCanAccessPath,
  type PortalRoleKey,
} from '../../lib/auth-routing';
import { getSession } from '../../lib/session';
import { ChevronLeft, Eye, EyeOff, Lock, Mail, Phone, RefreshCw, Shield } from 'lucide-react';

const isDev = import.meta.env.DEV;

type AccountOption = { userId: string; role: string; label: string; name: string; organizationName: string };

const ROLE_BADGE: Record<string, string> = {
  doctor: 'Doctor',
  assistant: 'Assistant',
  patient: 'Patient',
  admin: 'Admin',
};

function accountRoleLabel(role: string) {
  return ROLE_BADGE[role] ?? role;
}

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextParam = searchParams.get('next');
  const roleParam = searchParams.get('role');
  const orgParam = searchParams.get('org');
  const safeNext =
    nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : null;
  const preferredRole =
    roleParam === 'patient' || roleParam === 'doctor' || roleParam === 'assistant' ||
    roleParam === 'admin' || roleParam === 'org_owner' || roleParam === 'backend_admin'
      ? roleParam
      : null;
  // Dev convenience: prefill the demo phone for the portal the user clicked from.
  const devContactByRole: Record<string, string> = {
    assistant: '01816552091',
    org_owner: '01710000001',
    admin: '01710000002',
    backend_admin: '01701077793',
    doctor: '01711042309',
    patient: '01710000005',
  };
  const devDefaultContact = (preferredRole && devContactByRole[preferredRole]) || '01711042309';

  const [step, setStep] = useState<'login' | 'otp' | 'pick-account' | '2fa' | 'done'>('login');
  const [challengeToken, setChallengeToken] = useState('');
  const [twoFactorRole, setTwoFactorRole] = useState('');
  const [contact, setContact] = useState(isDev ? devDefaultContact : '');
  const [password, setPassword] = useState(
    isDev ? (preferredRole === 'backend_admin' ? 'evanputtosh' : 'demo1234') : '',
  );
  const [otp, setOtp] = useState('');
  const [otpHint, setOtpHint] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string | undefined>();
  const [doneProgress, setDoneProgress] = useState(false);
  const [useOtp, setUseOtp] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [pnvStatus, setPnvStatus] = useState<PnvStatus | null>(null);
  const [pnvLoading, setPnvLoading] = useState(false);
  const isAndroidNative = isAndroidApp();
  const isAndroidAppShell =
    searchParams.get('app') === 'android' ||
    (typeof window !== 'undefined' && !!(window as Window & { __CC_ANDROID__?: boolean }).__CC_ANDROID__);
  const preferredOrg = orgParam?.trim() || null;
  const sessionExpired = searchParams.get('session') === 'expired';
  const [existingSession, setExistingSession] = useState(() => getSession());
  const targetPortal = safeNext ? portalRoleForPath(safeNext) : null;
  const sessionMismatch =
    existingSession?.user &&
    safeNext &&
    targetPortal &&
    !roleCanAccessPath(existingSession.user.role, safeNext);
  const continuePath = existingSession?.user
    ? resolvePostLoginPath(
        roleHome(existingSession.user.role),
        existingSession.user.role,
        safeNext,
      )
    : '/';

  useEffect(() => {
    void fetchPnvStatus().then(setPnvStatus).catch(() => setPnvStatus(null));
  }, []);

  useEffect(() => {
    if (!isDev || !preferredRole) return;
    setContact(devContactByRole[preferredRole] ?? '01711042309');
    setPassword(preferredRole === 'backend_admin' ? 'evanputtosh' : 'demo1234');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preferredRole]);

  useEffect(() => {
    if (searchParams.get('logout') === '1') {
      clearApiToken();
      setExistingSession(null);
      const next = searchParams.get('next');
      const role = searchParams.get('role');
      const org = searchParams.get('org');
      if (isAndroidAppShell) {
        navigate(
          loginUrl({
            ...(next ? { next } : {}),
            ...(role ? { role } : {}),
            ...(org ? { org } : {}),
          }),
          { replace: true },
        );
        return;
      }
      const params = new URLSearchParams();
      if (next) params.set('next', next);
      if (role) params.set('role', role);
      if (org) params.set('org', org);
      navigate(params.size ? `/login?${params.toString()}` : '/login', { replace: true });
      return;
    }
    setExistingSession(getSession());
  }, [searchParams, navigate, isAndroidAppShell]);

  useEffect(() => {
    if (!isAndroidAppShell) return;
    if (searchParams.get('logout') === '1') return;
    if (searchParams.get('session') === 'expired') return;
    const session = getSession();
    if (!session?.user || step !== 'login' || sessionMismatch) return;

    let cancelled = false;
    void apiMe()
      .then(() => {
        if (cancelled) return;
        const dest = resolvePostLoginPath(
          roleHome(session.user.role),
          session.user.role,
          safeNext,
        );
        navigate(withAndroidAppQuery(dest), { replace: true });
      })
      .catch(() => {
        if (cancelled) return;
        clearApiToken();
      });
    return () => {
      cancelled = true;
    };
  }, [isAndroidAppShell, searchParams, step, safeNext, sessionMismatch, navigate]);

  const finishLogin = (home: string, role: string) => {
    const destination = resolvePostLoginPath(home, role, safeNext);
    setStep('done');
    requestAnimationFrame(() => setDoneProgress(true));
    setTimeout(() => navigate(destination), 1100);
  };

  const loginRoleHint = (userId?: string) =>
    userId || selectedUserId ? undefined : preferredRole ?? undefined;
  const loginOrgHint = (userId?: string) =>
    userId || selectedUserId ? undefined : preferredOrg ?? undefined;

  const handlePasswordLogin = async (userId?: string) => {
    setError(null);
    const pickedId = userId ?? selectedUserId;
    const picked = pickedId ? accounts.find((a) => a.userId === pickedId) : undefined;
    if (picked && safeNext && !roleCanAccessPath(picked.role, safeNext)) {
      setError(
        `${accountRoleLabel(picked.role)} profile cannot open ${portalLabel(portalRoleForPath(safeNext) as PortalRoleKey).toLowerCase()}. Pick another profile or use a different phone number.`,
      );
      return;
    }
    try {
      const res = await apiLogin(
        contact,
        password,
        pickedId,
        loginRoleHint(pickedId),
        loginOrgHint(pickedId),
      );
      if ('requires2fa' in res && res.requires2fa) {
        setChallengeToken(res.challengeToken);
        setTwoFactorRole(res.user.role);
        setOtp('');
        setStep('2fa');
        return;
      }
      if ('accessToken' in res) {
        finishLogin(res.home ?? roleHome(res.user.role), res.user.role);
      }
    } catch (e) {
      const err = e as { status?: number; code?: string; accounts?: AccountOption[]; message?: string };
      if (err.status === 409 && err.code === 'MULTIPLE_ACCOUNTS' && err.accounts?.length) {
        const autoId = pickAccountForNext(err.accounts, safeNext, preferredRole) ?? err.accounts[0].userId;
        await handlePasswordLogin(autoId);
        return;
      }
      setError(err.message ?? 'Login failed — is the API running?');
    }
  };

  const handleOtpVerify = async (userId?: string) => {
    setError(null);
    const pickedId = userId ?? selectedUserId;
    try {
      const res = await apiVerifyOtp(
        contact,
        otp,
        pickedId,
        loginRoleHint(pickedId),
        loginOrgHint(pickedId),
      );
      finishLogin(res.home ?? roleHome(res.user.role), res.user.role);
    } catch (e) {
      const err = e as { status?: number; code?: string; accounts?: AccountOption[]; message?: string };
      if (err.status === 409 && err.code === 'MULTIPLE_ACCOUNTS' && err.accounts?.length) {
        const autoId = pickAccountForNext(err.accounts, safeNext, preferredRole) ?? err.accounts[0].userId;
        await handleOtpVerify(autoId);
        return;
      }
      setError(err.message ?? 'Invalid OTP');
    }
  };

  const sendOtp = async () => {
    setError(null);
    const normalized = contact.trim().replace(/\s/g, '');
    if (!normalized) {
      setError('Enter your mobile number or email first');
      return;
    }
    const isPhone = /^01\d{9}$/.test(normalized);

    if (isAndroidNative && isPhone && pnvStatus?.enabled) {
      setPnvLoading(true);
      try {
        const verified = await nativePnvVerify(pnvStatus);
        if (verified?.token) {
          const entered = normalizeBdPhone(normalized);
          const simPhone = normalizeBdPhone(verified.phoneNumber);
          if (entered.length === 11 && simPhone.length === 11 && entered !== simPhone) {
            setError(`Your SIM number is ${simPhone}. Use that number or sign in with carrier verify.`);
            return;
          }
          await handlePnvLogin(undefined, verified.token);
          return;
        }
        if (pnvStatus.primary === 'firebase_pnv' && !pnvStatus.smsConfigured) {
          setError('Carrier verify did not complete. Allow the consent prompt, keep mobile data on, or use SMS code below.');
        }
      } catch {
        if (pnvStatus?.primary === 'firebase_pnv' && !pnvStatus?.smsConfigured) {
          setError('Carrier verification failed. SMS fallback is not configured.');
          return;
        }
      } finally {
        setPnvLoading(false);
      }
    }

    try {
      const res = await apiSendOtp(normalized);
      if (res.debugOtp) {
        setOtpHint(res.debugOtp);
        setOtp(res.debugOtp);
      } else {
        setOtpHint(null);
        setOtp('');
      }
      setUseOtp(true);
      setStep('otp');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send OTP');
    }
  };

  const handlePnvLogin = async (userId?: string, pnvToken?: string) => {
    setError(null);
    setPnvLoading(true);
    try {
      const verified = pnvToken
        ? { token: pnvToken, phoneNumber: '' }
        : await nativePnvVerify();
      if (!verified?.token) return;
      const pickedId = userId ?? selectedUserId;
      const res = await apiPnvLogin(
        verified.token,
        loginRoleHint(pickedId),
        loginOrgHint(pickedId),
        pickedId,
      );
      if ('requires2fa' in res && res.requires2fa) {
        setChallengeToken(res.challengeToken);
        setTwoFactorRole(res.user.role);
        setOtp('');
        setStep('2fa');
        return;
      }
      if ('accessToken' in res) {
        finishLogin(res.home ?? roleHome(res.user.role), res.user.role);
      }
    } catch (e) {
      const err = e as { status?: number; code?: string; accounts?: AccountOption[]; message?: string };
      if (err.status === 409 && err.code === 'MULTIPLE_ACCOUNTS' && err.accounts?.length) {
        setAccounts(err.accounts);
        setStep('pick-account');
        return;
      }
      setError(err.message ?? 'Carrier verification failed');
    } finally {
      setPnvLoading(false);
    }
  };

  return (
    <div className="auth-stage">
      <aside className="auth-aside">
        <Link className="auth-brand" to="/">
          <div className="logo">C</div>
          <div>
            <div className="bn-name">Connected Care</div>
            <div className="bn-sub">One account · Every portal</div>
          </div>
        </Link>
        <div className="auth-aside-body">
          <h2>
            Sign in to your <span className="accent">health workspace</span>
          </h2>
          <p>Doctors, patients, assistants, and clinic admins use the same login. We route you to the right portal automatically.</p>
          <ul className="auth-aside-list">
            <li>
              <Shield size={16} /> OTP &amp; password secured
            </li>
            <li>
              <Phone size={16} /> Mobile or email sign-in
            </li>
          </ul>
        </div>
      </aside>

      <main className="auth-main">
        {isAndroidAppShell ? (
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
        <div className="auth-card" style={{ maxWidth: 440 }}>
          {sessionExpired && (
            <div className="auth-banner warn" style={{ marginBottom: 16 }}>
              Your session expired. Please sign in again.
            </div>
          )}

          {existingSession?.user && searchParams.get('logout') !== '1' && (
            <div className={`auth-banner${sessionMismatch ? ' warn' : ' info'}`} style={{ marginBottom: 16 }}>
              {sessionMismatch && targetPortal ? (
                <>
                  Signed in as <b>{accountRoleLabel(existingSession.user.role)}</b>, but this link needs{' '}
                  <b>{portalLabel(targetPortal)}</b>.{' '}
                  <Link to={continuePath}>Open your {accountRoleLabel(existingSession.user.role).toLowerCase()} portal</Link>
                  {' · '}
                  <Link
                    to={`/login?logout=1&next=${encodeURIComponent(safeNext!)}&role=${targetPortal === 'backend' ? 'admin' : targetPortal}`}
                  >
                    Sign in to {portalLabel(targetPortal).toLowerCase()}
                  </Link>
                </>
              ) : (
                <>
                  Signed in as <b>{existingSession.user.name}</b>. <Link to={continuePath}>Continue</Link>
                  {' · '}
                  <Link to="/login?logout=1">Sign out</Link>
                </>
              )}
            </div>
          )}

          {step === 'login' && (
            <>
              {!isAndroidAppShell && (
                <Link to="/" className="auth-back">
                  <ChevronLeft size={18} /> Home
                </Link>
              )}
              <h1>Sign in</h1>
              <p className="lede">
                {isAndroidAppShell
                  ? 'One account for every portal — we route you automatically after sign-in.'
                  : 'Enter your mobile number or email and password.'}
              </p>

              {preferredRole === 'assistant' && (
                <div className="auth-banner info" style={{ marginBottom: 16 }}>
                  Opening <b>Assistant Portal</b> at <code>/desk</code>. Demo:{' '}
                  <code>01816552091</code> / <code>demo1234</code> (org <code>popular-diagnostics</code>).
                </div>
              )}

              <div className="auth-field">
                <label htmlFor="login-contact">Mobile number or email</label>
                <div className="auth-input-wrap">
                  {contact.includes('@') ? <Mail size={18} /> : <Phone size={18} />}
                  <input
                    id="login-contact"
                    className="input"
                    type="text"
                    placeholder="01XXXXXXXXX or you@email.com"
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                  />
                </div>
              </div>

              <div className="auth-field">
                <label htmlFor="login-password">Password</label>
                <div className="auth-input-wrap">
                  <Lock size={18} />
                  <input
                    id="login-password"
                    className="input"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button type="button" className="auth-eye" onClick={() => setShowPassword((v) => !v)} tabIndex={-1} aria-label={showPassword ? 'Hide password' : 'Show password'}>
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>
              <p style={{ margin: '-4px 0 8px', fontSize: 13 }}>
                <Link to="/forgot-password">Forgot password?</Link>
              </p>

              {error && <p className="auth-error">{error}</p>}

              <button type="button" className="btn btn-primary btn-lg auth-submit" onClick={() => void handlePasswordLogin()}>
                Sign in
              </button>

              <div className="auth-divider">or</div>

              <button type="button" className="btn btn-ghost btn-lg auth-submit" disabled={pnvLoading} onClick={() => void sendOtp()}>
                <Phone size={17} />
                {pnvLoading ? 'Verifying…' : 'Sign in with SMS code'}
              </button>

              <div className="auth-foot">
                New here? <Link to={withAndroidAppQuery('/register')}>Create account</Link>
              </div>

              {isAndroidAppShell && (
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

              {isDev && (
                <p className="muted" style={{ fontSize: 12, marginTop: 12 }}>
                  Demo doctor/patient/admin: 01711042309 / demo1234 · Assistant: 01816552091 / demo1234 · OTP 123456
                </p>
              )}
            </>
          )}

          {step === 'otp' && (
            <>
              <button type="button" className="auth-back" onClick={() => setStep('login')}>
                <ChevronLeft size={18} /> Back
              </button>
              <h1>Enter verification code</h1>
              <p className="lede">We sent a 6-digit code to {contact.includes('@') ? contact : `+88 ${contact}`}</p>
              {otpHint && pnvStatus?.demoOtpActive !== false && (
                <div className="auth-banner info" style={{ marginBottom: 12 }}>
                  Demo / test code: <b>{otpHint}</b>
                </div>
              )}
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
              <button type="button" className="btn btn-primary btn-lg auth-submit" onClick={() => void handleOtpVerify()}>
                Verify &amp; continue
              </button>
              <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 12 }} onClick={() => void sendOtp()}>
                <RefreshCw size={14} /> Resend code
              </button>
            </>
          )}

          {step === '2fa' && (
            <>
              <button type="button" className="auth-back" onClick={() => setStep('login')}>
                <ChevronLeft size={18} /> Back
              </button>
              <h1>Authenticator code</h1>
              <p className="lede">Enter the 6-digit code from your authenticator app to finish signing in.</p>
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
                    finishLogin(res.home ?? roleHome(twoFactorRole), twoFactorRole);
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
              <h1>Choose an account</h1>
              <p className="lede">
                This contact has more than one profile.
                {targetPortal ? ` Select the ${portalLabel(targetPortal).toLowerCase()} profile to continue.` : ' Select which one to open.'}
              </p>
              {targetPortal &&
                !accounts.some((a) => a.role === (targetPortal === 'backend' ? 'admin' : targetPortal)) && (
                  <div className="auth-banner warn" style={{ marginBottom: 12 }}>
                    No {portalLabel(targetPortal).toLowerCase()} profile on this contact.
                    {targetPortal === 'assistant' && ' Try demo assistant 01816552091.'}
                    {' '}Sign in with a different number or pick another profile below.
                  </div>
                )}
              <div style={{ display: 'grid', gap: 10, margin: '20px 0' }}>
                {accounts.map((a) => {
                  const matchesTarget =
                    !safeNext || roleCanAccessPath(a.role, safeNext);
                  return (
                    <button
                      key={a.userId}
                      type="button"
                      className={`role-opt${selectedUserId === a.userId ? ' on' : ''}`}
                      style={{ width: '100%', textAlign: 'left', opacity: matchesTarget ? 1 : 0.72 }}
                      onClick={() => setSelectedUserId(a.userId)}
                    >
                      <div className="rl" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className="badge b-mint" style={{ fontSize: 11, padding: '2px 8px' }}>
                          {accountRoleLabel(a.role)}
                        </span>
                        {a.label}
                      </div>
                      <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                        {a.name}
                        {!matchesTarget && safeNext && targetPortal
                          ? ` · cannot open ${portalLabel(targetPortal).toLowerCase()}`
                          : ''}
                      </div>
                    </button>
                  );
                })}
              </div>
              {error && <p className="auth-error">{error}</p>}
              <button
                type="button"
                className="btn btn-primary btn-lg auth-submit"
                disabled={!selectedUserId}
                onClick={() => (useOtp ? void handleOtpVerify(selectedUserId) : void handlePasswordLogin(selectedUserId))}
              >
                Continue
              </button>
            </>
          )}

          {step === 'done' && (
            <div className="auth-done">
              <div className={`auth-done-ring${doneProgress ? ' on' : ''}`}>
                <Shield size={32} />
              </div>
              <h1>Welcome back</h1>
              <p className="lede">Taking you to your portal…</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
