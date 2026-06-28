import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '@/lib/api';
import { API_BASE } from '@/lib/api-config';

export function ForgotPasswordPage() {
  const [contact, setContact] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError(null);
    const trimmed = contact.trim();
    if (!trimmed) {
      setError('Enter your mobile number or email.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`${API_BASE}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contact: trimmed }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new ApiError(err.error?.message ?? 'Could not send reset link', res.status);
      }
      setSent(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not send reset link.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pa-login">
      <div className="pa-login-hero">
        <div className="pa-login-brand">
          <div className="pa-login-logo">C</div>
          <div>
            <div className="pa-login-brand-name">Connected Care</div>
            <div className="pa-login-brand-sub">Reset password</div>
          </div>
        </div>
        <h1>Forgot password?</h1>
        <p>Enter your mobile number or email. We will send reset instructions if an account exists.</p>
      </div>
      <div className="pa-login-sheet">
        {sent ? (
          <div className="pa-banner info">
            If an account exists for that contact, reset instructions were sent. Check SMS or email.
          </div>
        ) : (
          <>
            <div className="pa-field">
              <label htmlFor="forgot-contact">Mobile or email</label>
              <input
                id="forgot-contact"
                className="pa-input"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="01XXXXXXXXX or you@email.com"
                autoComplete="email tel"
              />
            </div>
            {error && <p className="pa-error" role="alert">{error}</p>}
            <button type="button" className="btn btn-primary btn-lg pa-submit" disabled={busy} onClick={() => void submit()}>
              {busy ? 'Sending…' : 'Send reset link'}
            </button>
          </>
        )}
        <p className="pa-auth-foot">
          <Link to="/login">← Back to sign in</Link>
        </p>
      </div>
    </div>
  );
}
