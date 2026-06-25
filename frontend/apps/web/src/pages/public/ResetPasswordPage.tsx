import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../../lib/api';
import { passwordStrength } from '../../lib/constants';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const strength = passwordStrength(password);

  const submit = async () => {
    setError(null);
    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match');
      return;
    }
    if (!token) {
      setError('Invalid reset link');
      return;
    }
    try {
      await apiFetch('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, password }),
      });
      setDone(true);
      setTimeout(() => navigate('/login'), 2000);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Reset failed');
    }
  };

  return (
    <div className="auth-page">
      <main className="auth-main">
        <div className="auth-card" style={{ maxWidth: 420 }}>
          {done ? (
            <>
              <h1>Password updated</h1>
              <p className="lede">Redirecting to sign in…</p>
            </>
          ) : (
            <>
              <h1>Set new password</h1>
              <p className="lede">Choose a strong password for your account.</p>
              <div className="auth-field">
                <label>New password</label>
                <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
                {password && <p className="muted" style={{ fontSize: 12, marginTop: 4 }}>Strength: {strength.label}</p>}
              </div>
              <div className="auth-field">
                <label>Confirm password</label>
                <input className="input" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
              </div>
              {error && <p className="auth-error">{error}</p>}
              <button type="button" className="btn btn-primary btn-lg auth-submit" onClick={() => void submit()}>
                Update password
              </button>
              <div className="auth-foot">
                <Link to="/login">Back to sign in</Link>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
