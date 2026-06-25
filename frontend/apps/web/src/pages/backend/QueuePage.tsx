import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { BackendPortal } from '../../layouts/BackendPortal';
import { usePortalT } from '../../context/PortalI18nContext';
import { apiFetch } from '../../lib/api';
import { setChamberId, useChamberId, usePatients, useQueueState } from './hooks';

export default function BackendQueuePage() {
  const t = usePortalT();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const { chamberId, chambers } = useChamberId();
  const { data: queue, isLoading } = useQueueState(chamberId);
  const { data: patientData } = usePatients(1, 500);
  const patients = patientData?.items ?? [];
  const [checkInPatientId, setCheckInPatientId] = useState('');

  const action = async (path: string, body: object) => {
    if (!chamberId) return;
    try {
      await apiFetch(path, { method: 'POST', body: JSON.stringify({ chamberId, ...body }) });
      qc.invalidateQueries({ queryKey: ['backend-queue'] });
      showToast('Queue updated');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Action failed');
    }
  };

  const checkIn = async () => {
    if (!chamberId || !checkInPatientId) return;
    try {
      await apiFetch('/queue/check-in', {
        method: 'POST',
        body: JSON.stringify({ chamberId, patientId: checkInPatientId }),
      });
      qc.invalidateQueries({ queryKey: ['backend-queue'] });
      setCheckInPatientId('');
      showToast('Patient checked in');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Check-in failed');
    }
  };

  return (
    <BackendPortal activePage="queue" title="Live queue">
      <PageHeader title="Live queue" subtitle="POST /api/v1/queue/* — synced with doctor & assistant portals" />
      <div className="toolbar" style={{ marginBottom: 16, display: 'flex', gap: 12, alignItems: 'center' }}>
        <label>Chamber:</label>
        <select
          className="input"
          value={chamberId ?? ''}
          onChange={(e) => {
            setChamberId(e.target.value);
            window.location.reload();
          }}
        >
          {chambers.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        {queue?.paused && <Badge>Paused</Badge>}
      </div>
      <div style={{ marginBottom: 16 }}>
      <Card>
        <div className="card-h"><h3>Check in patient</h3></div>
        <div style={{ padding: 20, display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <label style={{ flex: 1, minWidth: 200 }}>
            <span className="muted" style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>Patient</span>
            <select className="input" value={checkInPatientId} onChange={(e) => setCheckInPatientId(e.target.value)}>
              <option value="">Select patient…</option>
              {(patients as Array<{ id: string; name: string; phone?: string }>).map((p) => (
                <option key={p.id} value={p.id}>{p.name}{p.phone ? ` · ${p.phone}` : ''}</option>
              ))}
            </select>
          </label>
          <button type="button" className="btn btn-primary" disabled={!checkInPatientId || !chamberId} onClick={() => void checkIn()}>
            {t('common.checkIn', 'Check in')}
          </button>
        </div>
      </Card>
      </div>
      <div className="grid-2">
        <Card>
          <div className="card-h">
            <h3>Now consulting</h3>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-soft btn-sm" onClick={() => action('/queue/complete', {})}>Complete</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => action('/queue/skip', {})}>Skip</button>
            </div>
          </div>
          <div style={{ padding: 20 }}>
            {queue?.current ? (
              <div>
                <div style={{ fontSize: 28, fontWeight: 700 }}>{queue.current.token}</div>
                <div>{queue.current.name}</div>
                <div className="muted">{queue.current.meta}</div>
              </div>
            ) : (
              <p className="muted">No active consultation</p>
            )}
          </div>
        </Card>
        <Card>
          <div className="card-h">
            <h3>Waiting</h3>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => action('/queue/call-next', {})}>
              Call next
            </button>
          </div>
          {isLoading ? (
            <p style={{ padding: 20 }}>Loading…</p>
          ) : (
            <div style={{ padding: '8px 20px 16px' }}>
              {queue?.waiting?.length === 0 && <p className="muted">Queue empty</p>}
              {queue?.waiting?.map((e) => (
                <div key={e.id} className="qrow" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: '1px solid var(--color-border)' }}>
                  <span className="badge b-blue">{e.token}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600 }}>{e.name}</div>
                    <div className="muted" style={{ fontSize: 12 }}>{e.meta}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </BackendPortal>
  );
}
