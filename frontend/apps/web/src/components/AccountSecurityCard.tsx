import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, useToast } from '@connected-care/ui';
import { Moon, Sun } from 'lucide-react';
import { apiFetch, apiMe } from '../lib/api';
import { useDarkMode } from '../hooks/useDarkMode';

export function AccountSecurityCard() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const { dark, toggle: toggleTheme } = useDarkMode();

  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [contactPassword, setContactPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const { data: me, isLoading } = useQuery({
    queryKey: ['auth-me'],
    queryFn: apiMe,
  });

  useEffect(() => {
    if (me?.user) {
      setPhone(me.user.phone ?? '');
      setEmail(me.user.email ?? '');
    }
  }, [me?.user]);

  const updateContact = useMutation({
    mutationFn: (payload: { phone?: string; email?: string; currentPassword: string }) =>
      apiFetch<{ ok: boolean; phone: string; email: string | null }>('/auth/me/contact', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      setPhone(res.phone);
      setEmail(res.email ?? '');
      setContactPassword('');
      void qc.invalidateQueries({ queryKey: ['auth-me'] });
      showToast('Contact details updated');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not update contact'),
  });

  const changePassword = useMutation({
    mutationFn: () =>
      apiFetch('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      }),
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('Password updated');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not change password'),
  });

  const user = me?.user;
  const passwordsMatch = newPassword === confirmPassword;
  const canChangePassword =
    currentPassword.length > 0 &&
    newPassword.length >= 6 &&
    passwordsMatch &&
    !changePassword.isPending;

  const phoneChanged = user && phone.replace(/\s/g, '') !== (user.phone ?? '').replace(/\s/g, '');
  const emailChanged = user && email.trim().toLowerCase() !== (user.email ?? '').trim().toLowerCase();
  const canUpdateContact =
    contactPassword.length > 0 &&
    (phoneChanged || emailChanged) &&
    !updateContact.isPending &&
    (!phoneChanged || /^01\d{9}$/.test(phone.replace(/\s/g, '')));

  return (
    <Card>
      <div className="card-h">
        <h3>Account &amp; security</h3>
      </div>
      <div style={{ padding: 20 }}>
        {isLoading ? (
          <p className="muted" style={{ fontSize: 13 }}>Loading account…</p>
        ) : user ? (
          <>
            <div className="auth-field">
              <label>Mobile number</label>
              <input
                className="input"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
              />
            </div>
            <div className="auth-field">
              <label>Email</label>
              <input
                className="input"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@email.com"
              />
            </div>
            <div className="auth-field">
              <label>Current password (required to save phone or email)</label>
              <input
                className="input"
                type="password"
                autoComplete="current-password"
                value={contactPassword}
                onChange={(e) => setContactPassword(e.target.value)}
              />
            </div>
            <button
              type="button"
              className="btn btn-primary"
              style={{ marginBottom: 24 }}
              disabled={!canUpdateContact}
              onClick={() =>
                updateContact.mutate({
                  currentPassword: contactPassword,
                  ...(phoneChanged ? { phone: phone.replace(/\s/g, '') } : {}),
                  ...(emailChanged ? { email: email.trim().toLowerCase() } : {}),
                })
              }
            >
              {updateContact.isPending ? 'Saving…' : 'Save phone & email'}
            </button>

            <h4 style={{ margin: '0 0 12px', fontSize: 15 }}>Change password</h4>
            <div className="auth-field">
              <label>Current password</label>
              <input
                className="input"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
            <div className="auth-field">
              <label>New password</label>
              <input
                className="input"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <div className="auth-field">
              <label>Confirm new password</label>
              <input
                className="input"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
            {confirmPassword && !passwordsMatch && (
              <p className="muted" style={{ fontSize: 13, color: 'var(--color-danger, #c0392b)' }}>
                Passwords do not match
              </p>
            )}
            <button
              type="button"
              className="btn btn-primary"
              disabled={!canChangePassword}
              onClick={() => changePassword.mutate()}
            >
              {changePassword.isPending ? 'Updating…' : 'Update password'}
            </button>

            <div style={{ marginTop: 28, paddingTop: 20, borderTop: '1px solid var(--color-border)' }}>
              <h4 style={{ margin: '0 0 12px', fontSize: 15 }}>Appearance</h4>
              <button type="button" className="btn btn-ghost" onClick={toggleTheme}>
                {dark ? <Sun size={17} /> : <Moon size={17} />}
                {dark ? 'Switch to light mode' : 'Switch to dark mode'}
              </button>
            </div>
          </>
        ) : (
          <p className="muted" style={{ fontSize: 13 }}>Could not load account details.</p>
        )}
      </div>
    </Card>
  );
}
