import { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../../lib/api';

export default function ForgotPasswordPage() {
  const [contact, setContact] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    try {
      await apiFetch('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ contact: contact.trim() }),
      });
      setSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send reset link');
    }
  };

  return (
    <div className="auth-page">
      <main className="auth-main">
        <div className="auth-card" style={{ maxWidth: 420 }}>
          <h1>Forgot password?</h1>
          <p className="lede">Enter your mobile number or email. We&apos;ll send reset instructions.</p>
          {sent ? (
            <p style={{ color: '#166534' }}>If an account exists, reset instructions were sent.</p>
          ) : (
            <>
              <div className="auth-field">
                <label>Mobile or email</label>
                <input className="input" value={contact} onChange={(e) => setContact(e.target.value)} placeholder="01XXXXXXXXX or you@email.com" />
              </div>
              {error && <p className="auth-error">{error}</p>}
              <button type="button" className="btn btn-primary btn-lg auth-submit" onClick={() => void submit()}>
                Send reset link
              </button>
            </>
          )}
          <div className="auth-foot">
            <Link to="/login">Back to sign in</Link>
          </div>
        </div>
      </main>
    </div>
  );
}
