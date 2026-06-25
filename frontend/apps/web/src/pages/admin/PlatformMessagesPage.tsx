import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';

type Thread = {
  organizationId: string;
  organizationName: string;
  patientId: string;
  patientName: string;
  patientPhone: string;
  lastMessage: string;
  lastAt: string;
  lastSenderRole: string;
  lastSenderName: string;
};

type ThreadMessage = {
  id: string;
  body: string;
  senderName: string;
  senderRole: string;
  at: string;
};

export default function PlatformMessagesPage() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<Thread | null>(null);
  const [reply, setReply] = useState('');

  const { data = [], isLoading, error, refetch } = useQuery({
    queryKey: ['platform-messages'],
    queryFn: () => apiFetch<Thread[]>('/platform/messages'),
  });

  const threadKey = selected ? ['platform-message-thread', selected.organizationId, selected.patientId] : null;
  const { data: threadMessages = [], isLoading: threadLoading } = useQuery({
    queryKey: threadKey ?? ['platform-message-thread', 'none'],
    queryFn: () =>
      apiFetch<ThreadMessage[]>(
        `/platform/messages/${selected!.organizationId}/${selected!.patientId}`,
      ),
    enabled: !!selected,
  });

  const sendReply = useMutation({
    mutationFn: (body: string) =>
      apiFetch(`/platform/messages/${selected!.organizationId}/${selected!.patientId}`, {
        method: 'POST',
        body: JSON.stringify({ body }),
      }),
    onSuccess: () => {
      setReply('');
      void qc.invalidateQueries({ queryKey: threadKey ?? [] });
      void qc.invalidateQueries({ queryKey: ['platform-messages'] });
      showToast('Reply sent to patient');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Send failed'),
  });

  return (
    <AdminPortal activePage="platform-messages" title="Messages">
      <PageHeader title="Cross-clinic messages" subtitle="Platform support can reply to patient threads" />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        <div style={{ display: 'grid', gridTemplateColumns: selected ? '1fr 1fr' : '1fr', gap: 16 }}>
          <Card>
            <div className="card-h">
              <h3>Threads</h3>
              <Badge>{data.length}</Badge>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Clinic</th>
                    <th>Patient</th>
                    <th>Last message</th>
                    <th>When</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((t) => (
                    <tr
                      key={`${t.organizationId}:${t.patientId}`}
                      style={{ cursor: 'pointer', background: selected?.patientId === t.patientId && selected?.organizationId === t.organizationId ? 'var(--color-surface-2)' : undefined }}
                      onClick={() => setSelected(t)}
                    >
                      <td>{t.organizationName}</td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{t.patientName}</div>
                        <div className="muted" style={{ fontSize: 12 }}>{t.patientPhone}</div>
                      </td>
                      <td style={{ maxWidth: 220 }}>{t.lastMessage}</td>
                      <td>{new Date(t.lastAt).toLocaleString('en-GB')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {selected && (
            <Card>
              <div className="card-h">
                <h3>{selected.patientName}</h3>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelected(null)}>
                  Close
                </button>
              </div>
              <div style={{ padding: '0 20px 12px', maxHeight: 320, overflowY: 'auto' }}>
                {threadLoading && <p className="muted">Loading thread…</p>}
                {!threadLoading && threadMessages.length === 0 && <p className="muted">No messages</p>}
                {threadMessages.map((m) => (
                  <div key={m.id} style={{ marginBottom: 12, padding: 10, borderRadius: 8, background: 'var(--color-surface-2)' }}>
                    <div style={{ fontSize: 12, color: 'var(--color-muted)', marginBottom: 4 }}>
                      {m.senderName} ({m.senderRole}) · {new Date(m.at).toLocaleString()}
                    </div>
                    <div>{m.body}</div>
                  </div>
                ))}
              </div>
              <div style={{ padding: '0 20px 20px', display: 'flex', gap: 8 }}>
                <input
                  className="input"
                  style={{ flex: 1 }}
                  placeholder="Platform support reply…"
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && reply.trim()) sendReply.mutate(reply.trim());
                  }}
                />
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={!reply.trim() || sendReply.isPending}
                  onClick={() => sendReply.mutate(reply.trim())}
                >
                  Send
                </button>
              </div>
            </Card>
          )}
        </div>
      </PageState>
    </AdminPortal>
  );
}
