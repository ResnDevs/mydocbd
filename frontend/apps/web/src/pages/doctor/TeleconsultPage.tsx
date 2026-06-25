import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Badge, Card, PageHeader } from '@connected-care/ui';
import { DoctorPortal } from '../../layouts/DoctorPortal';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';

export default function TeleconsultPage() {
  const { apptId = '' } = useParams();
  const [started, setStarted] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['teleconsult', apptId],
    queryFn: () =>
      apiFetch<{
        roomName: string;
        joinUrl: string;
        provider?: 'daily' | 'jitsi';
        patientName: string;
        chamber: string;
        slotAt: string;
      }>(`/appointments/${apptId}/teleconsult`),
    enabled: !!apptId,
  });

  const roomName = data?.roomName ?? `cc-${apptId}`;
  const iframeUrl = data?.joinUrl ?? `https://meet.jit.si/${roomName}`;

  return (
    <DoctorPortal activePage="appointments" title="Teleconsult" breadcrumb={`Teleconsult > ${apptId}`}>
      <PageHeader
        title="Video consultation"
        subtitle={data ? `${data.patientName} · ${data.chamber} · ${new Date(data.slotAt).toLocaleString()}` : `Room ${roomName}`}
      />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        <div className="grid-2-tc">
          <Card>
            {started ? (
              <iframe
                title="Video consultation"
                src={`${iframeUrl}${iframeUrl.includes('jit.si') ? '#config.prejoinPageEnabled=false' : ''}`}
                allow="camera; microphone; fullscreen; display-capture"
                style={{ width: '100%', aspectRatio: '16/9', border: 0, borderRadius: 12, margin: 20 }}
              />
            ) : (
              <div style={{ aspectRatio: '16/9', background: 'var(--color-primary-dark)', borderRadius: 12, display: 'grid', placeItems: 'center', color: '#A9AEC9', margin: 20 }}>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 48, marginBottom: 12 }}>📹</div>
                  <div>Ready to start video consultation</div>
                  <div style={{ fontSize: 13, marginTop: 8 }}>Room: {roomName}</div>
                </div>
              </div>
            )}
            <div style={{ padding: '0 20px 20px', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary" onClick={() => setStarted(true)}>
                {started ? 'Reconnect' : 'Start call'}
              </button>
              {started && (
                <button type="button" className="btn btn-ghost" onClick={() => setStarted(false)}>End call</button>
              )}
              <Link to="/app/appointments" className="btn btn-soft" style={{ marginLeft: 'auto' }}>Back to appointments</Link>
            </div>
          </Card>
          <Card>
            <div className="card-h"><h3>Share with patient</h3><Badge variant="blue">{data?.provider === 'daily' ? 'Daily.co' : 'Jitsi'}</Badge></div>
            <div style={{ padding: 20, fontSize: 13.5 }}>
              <p>Share this room link with the patient before the appointment:</p>
              <code style={{ display: 'block', padding: 12, background: 'var(--color-bg-soft)', borderRadius: 8, fontSize: 12, wordBreak: 'break-all' }}>
                {data?.joinUrl ?? `https://meet.jit.si/${roomName}`}
              </code>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ marginTop: 12 }}
                onClick={() => void navigator.clipboard?.writeText(data?.joinUrl ?? `https://meet.jit.si/${roomName}`)}
              >
                Copy link
              </button>
            </div>
          </Card>
        </div>
      </PageState>
    </DoctorPortal>
  );
}
