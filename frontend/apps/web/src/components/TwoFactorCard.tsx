import { useState } from 'react';
import { Card, useToast } from '@connected-care/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';

export function TwoFactorCard() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [totpCode, setTotpCode] = useState('');
  const [setupUri, setSetupUri] = useState<string | null>(null);
  const [setupSecret, setSetupSecret] = useState<string | null>(null);

  const twoFa = useQuery({
    queryKey: ['2fa-status'],
    queryFn: () => apiFetch<{ enabled: boolean; configured: boolean }>('/auth/2fa/status'),
  });

  const setup2fa = useMutation({
    mutationFn: () => apiFetch<{ secret: string; uri: string }>('/auth/2fa/setup', { method: 'POST' }),
    onSuccess: (res) => {
      setSetupSecret(res.secret);
      setSetupUri(res.uri);
      showToast('Scan the URI in your authenticator app');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Setup failed'),
  });

  const enable2fa = useMutation({
    mutationFn: () => apiFetch('/auth/2fa/enable', { method: 'POST', body: JSON.stringify({ code: totpCode }) }),
    onSuccess: () => {
      setTotpCode('');
      setSetupUri(null);
      setSetupSecret(null);
      void qc.invalidateQueries({ queryKey: ['2fa-status'] });
      showToast('Two-factor authentication enabled');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Invalid code'),
  });

  const disable2fa = useMutation({
    mutationFn: () => apiFetch('/auth/2fa/disable', { method: 'POST', body: JSON.stringify({ code: totpCode }) }),
    onSuccess: () => {
      setTotpCode('');
      void qc.invalidateQueries({ queryKey: ['2fa-status'] });
      showToast('Two-factor authentication disabled');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Invalid code'),
  });

  return (
    <Card>
      <div className="card-h"><h3>Two-factor authentication</h3></div>
      <div style={{ padding: 20 }}>
        <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>
          {twoFa.data?.enabled ? '2FA is enabled for this account.' : 'Add an authenticator app for extra sign-in security.'}
        </p>
        {!twoFa.data?.enabled && (
          <>
            <button type="button" className="btn btn-soft btn-sm" disabled={setup2fa.isPending} onClick={() => setup2fa.mutate()}>
              Generate setup key
            </button>
            {setupSecret && (
              <div style={{ marginTop: 12, fontSize: 13 }}>
                <div>Secret: <code>{setupSecret}</code></div>
                {setupUri && <div className="muted" style={{ marginTop: 6, wordBreak: 'break-all' }}>{setupUri}</div>}
              </div>
            )}
          </>
        )}
        <div className="auth-field" style={{ marginTop: 12 }}>
          <label>Authenticator code</label>
          <input
            className="input"
            value={totpCode}
            onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
            maxLength={6}
            placeholder="123456"
          />
        </div>
        {twoFa.data?.enabled ? (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={disable2fa.isPending || totpCode.length < 6}
            onClick={() => disable2fa.mutate()}
          >
            Disable 2FA
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={enable2fa.isPending || totpCode.length < 6}
            onClick={() => enable2fa.mutate()}
          >
            Enable 2FA
          </button>
        )}
      </div>
    </Card>
  );
}
