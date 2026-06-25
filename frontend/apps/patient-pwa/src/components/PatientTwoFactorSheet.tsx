import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Sheet } from '@/components/Sheet';
import { useToast } from '@/context/ToastContext';
import { patientFetch } from '@/lib/api';

type Props = { open: boolean; onClose: () => void };

export function PatientTwoFactorSheet({ open, onClose }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [setupSecret, setSetupSecret] = useState<string | null>(null);
  const [setupUri, setSetupUri] = useState<string | null>(null);
  const loadStatus = async () => {
    try {
      const s = await patientFetch<{ enabled: boolean }>('/auth/2fa/status');
      setEnabled(s.enabled);
    } catch {
      setEnabled(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    void loadStatus();
  }, [open]);

  const setup = async () => {
    try {
      const res = await patientFetch<{ secret: string; uri: string }>('/auth/2fa/setup', { method: 'POST' });
      setSetupSecret(res.secret);
      setSetupUri(res.uri);
      showToast(t('profile.2faSetup', { defaultValue: 'Scan the code in your authenticator app' }));
    } catch {
      showToast(t('profile.2faError', { defaultValue: 'Could not start 2FA setup' }));
    }
  };

  const enable = async () => {
    try {
      await patientFetch('/auth/2fa/enable', { method: 'POST', body: JSON.stringify({ code: totpCode }) });
      setTotpCode('');
      setSetupSecret(null);
      setSetupUri(null);
      setEnabled(true);
      showToast(t('profile.2faEnabled', { defaultValue: 'Two-factor authentication enabled' }));
    } catch {
      showToast(t('profile.2faInvalid', { defaultValue: 'Invalid code' }));
    }
  };

  const disable = async () => {
    try {
      await patientFetch('/auth/2fa/disable', { method: 'POST', body: JSON.stringify({ code: totpCode }) });
      setTotpCode('');
      setEnabled(false);
      showToast(t('profile.2faDisabled', { defaultValue: 'Two-factor authentication disabled' }));
    } catch {
      showToast(t('profile.2faInvalid', { defaultValue: 'Invalid code' }));
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title={t('profile.security')}>
      <div className="sheet-body">
        <p className="muted" style={{ fontSize: 14 }}>
          {enabled
            ? t('profile.2faOn', { defaultValue: '2FA is enabled for your account.' })
            : t('profile.2faOff', { defaultValue: 'Add an authenticator app for extra sign-in security.' })}
        </p>
        {!enabled && (
          <button type="button" className="btn btn-soft" style={{ marginBottom: 12 }} onClick={() => void setup()}>
            {t('profile.2faGenerate', { defaultValue: 'Generate setup key' })}
          </button>
        )}
        {setupSecret && (
          <div style={{ fontSize: 13, marginBottom: 12, wordBreak: 'break-all' }}>
            <div>Secret: <code>{setupSecret}</code></div>
            {setupUri && <div className="muted" style={{ marginTop: 6 }}>{setupUri}</div>}
          </div>
        )}
        <input
          className="input"
          value={totpCode}
          onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
          maxLength={6}
          placeholder="123456"
          style={{ marginBottom: 12 }}
        />
        {enabled ? (
          <button type="button" className="btn btn-ghost" disabled={totpCode.length < 6} onClick={() => void disable()}>
            {t('profile.2faDisable', { defaultValue: 'Disable 2FA' })}
          </button>
        ) : (
          <button type="button" className="btn btn-primary" disabled={totpCode.length < 6} onClick={() => void enable()}>
            {t('profile.2faEnable', { defaultValue: 'Enable 2FA' })}
          </button>
        )}
      </div>
    </Sheet>
  );
}
