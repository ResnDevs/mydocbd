import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Card, useToast } from '@connected-care/ui';
import { useMutation } from '@tanstack/react-query';
import { usePortalT } from '../context/PortalI18nContext';
import { apiFetch } from '../lib/api';

type Snapshot = {
  sourceOrgName: string;
  patient: { name: string; age: number; sex: string; blood: string; phone: string };
  history: Array<{ type: string; summary: string; eventDate: string }>;
  prescriptions: Array<{ dx?: string; issuedAt?: string; lines: Array<{ name: string }> }>;
};

export function ImportSharedRecordModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = usePortalT();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [preview, setPreview] = useState<Snapshot | null>(null);

  const lookup = useMutation({
    mutationFn: () => apiFetch<{ snapshot: Snapshot }>(`/record-shares/lookup?code=${encodeURIComponent(code.trim())}`),
    onSuccess: (res) => setPreview(res.snapshot),
    onError: (e) => showToast(e instanceof Error ? e.message : 'Invalid code'),
  });

  const importShare = useMutation({
    mutationFn: () => apiFetch<{ patientId: string; created: boolean; sourceOrgName: string }>('/record-shares/import', { method: 'POST', body: JSON.stringify({ code: code.trim() }) }),
    onSuccess: (res) => {
      showToast(res.created ? `Patient created from ${res.sourceOrgName}` : `History merged from ${res.sourceOrgName}`);
      onClose();
      setCode('');
      setPreview(null);
      navigate(`/app/patients/${res.patientId}`);
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Import failed'),
  });

  if (!open) return null;

  return (
    <div className="modal-overlay" onClick={onClose} role="presentation">
      <div className="modal card" style={{ maxWidth: 520, width: '100%' }} onClick={(e) => e.stopPropagation()}>
        <div className="card-h">
          <h3>{t('patients.importShared', 'Import from another clinic')}</h3>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>{t('common.cancel', 'Cancel')}</button>
        </div>
        <div style={{ padding: 20, display: 'grid', gap: 12 }}>
          <input
            className="input"
            placeholder={t('patients.shareCodePlaceholder', 'Share code e.g. CC-ABCDE-12345')}
            value={code}
            onChange={(e) => { setCode(e.target.value.toUpperCase()); setPreview(null); }}
          />
          <button type="button" className="btn btn-soft btn-sm" disabled={!code.trim() || lookup.isPending} onClick={() => lookup.mutate()}>
            {t('patients.previewShare', 'Preview record')}
          </button>
          {preview && (
            <Card>
              <div style={{ padding: 16 }}>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>{preview.patient.name}</div>
                <div className="muted" style={{ fontSize: 12, marginBottom: 12 }}>
                  From <Badge variant="blue">{preview.sourceOrgName}</Badge> · {preview.patient.age}y · {preview.patient.phone}
                </div>
                <div className="muted" style={{ fontSize: 12 }}>
                  {preview.history.length} history events · {preview.prescriptions.length} prescriptions
                </div>
              </div>
            </Card>
          )}
          <button
            type="button"
            className="btn btn-primary"
            disabled={!preview || importShare.isPending}
            onClick={() => importShare.mutate()}
          >
            {t('patients.importToClinic', 'Import into my clinic')}
          </button>
        </div>
      </div>
    </div>
  );
}
