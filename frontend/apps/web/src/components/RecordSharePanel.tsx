import { useState } from 'react';
import { Badge, Card, useToast } from '@connected-care/ui';
import { usePortalT } from '../context/PortalI18nContext';
import { useCreateRecordShare, usePatientRecordShares, useRevokeRecordShare } from '../hooks/clinical';

type Props = { patientId: string };

export function RecordSharePanel({ patientId }: Props) {
  const t = usePortalT();
  const { showToast } = useToast();
  const { data: shares = [] } = usePatientRecordShares(patientId);
  const createShare = useCreateRecordShare(patientId);
  const revokeShare = useRevokeRecordShare(patientId);

  const [latestCode, setLatestCode] = useState<string | null>(null);

  const create = async () => {
    try {
      const res = await createShare.mutateAsync({ daysValid: 7 });
      setLatestCode(res.shareCode);
      showToast('Share code created — valid 7 days');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not create share code');
    }
  };

  const revoke = async (shareId: string) => {
    try {
      await revokeShare.mutateAsync(shareId);
      showToast('Share code revoked');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not revoke');
    }
  };

  const copyCode = (code: string) => {
    void navigator.clipboard.writeText(code).then(
      () => showToast('Code copied'),
      () => showToast(code),
    );
  };

  return (
    <Card>
      <div className="card-h">
        <h3>{t('patientHistory.crossClinicShare', 'Cross-clinic share')}</h3>
        <button type="button" className="btn btn-soft btn-sm" disabled={createShare.isPending} onClick={() => void create()}>
          + {t('patientHistory.newShareCode', 'New share code')}
        </button>
      </div>
      {(latestCode || shares.some((s) => s.active)) && (
        <div style={{ padding: '0 20px 12px' }}>
          <p className="muted" style={{ fontSize: 13, margin: '0 0 8px' }}>
            {t('patientHistory.shareHint', 'Give this code to another clinic — they can import read-only history. Expires in 7 days.')}
          </p>
        </div>
      )}
      {latestCode && (
        <div style={{ padding: '0 20px 16px', display: 'flex', gap: 10, alignItems: 'center' }}>
          <code style={{ fontSize: 18, fontWeight: 700, letterSpacing: 1 }}>{latestCode}</code>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => copyCode(latestCode)}>{t('common.copy', 'Copy')}</button>
        </div>
      )}
      {shares.length === 0 && !latestCode ? (
        <p className="muted" style={{ padding: '0 20px 16px' }}>{t('patientHistory.noShares', 'No active share codes')}</p>
      ) : (
        shares.map((s) => (
          <div key={s.id} style={{ padding: '11px 20px', borderTop: '1px solid var(--color-border)', display: 'flex', gap: 12, alignItems: 'center', fontSize: 13 }}>
            <code>{s.shareCode}</code>
            <Badge variant={s.active ? 'success' : 'orange'}>{s.active ? 'active' : 'expired'}</Badge>
            <span className="muted" style={{ flex: 1 }}>{new Date(s.expiresAt).toLocaleDateString()}</span>
            {s.accessedByName && <span className="muted">→ {s.accessedByName}</span>}
            {s.active && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void revoke(s.id)}>{t('common.revoke', 'Revoke')}</button>
            )}
          </div>
        ))
      )}
    </Card>
  );
}
