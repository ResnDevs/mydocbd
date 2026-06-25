import { useState, type ComponentType, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Badge, Card, PageHeader } from '@connected-care/ui';
import { PageState } from '../../components/PageState';
import { usePatientMessages, useSendPatientMessage } from '../../hooks/clinical';
import { apiFetch } from '../../lib/api';
import { usePortalT } from '../../context/PortalI18nContext';
import { useToast } from '@connected-care/ui';

type InboxThread = {
  patientId: string;
  patientName: string;
  patientInit: string;
  patientPhone: string;
  lastMessage: string;
  lastAt: string;
  lastSenderRole: string;
  lastSenderName: string;
};

type Portal = 'doctor' | 'assistant';

function ThreadPanel({ patientId, patientPath }: { patientId: string; patientPath: string }) {
  const t = usePortalT();
  const { showToast } = useToast();
  const { data: messages = [], isLoading } = usePatientMessages(patientId);
  const sendMessage = useSendPatientMessage(patientId);
  const [reply, setReply] = useState('');

  return (
    <Card>
      <div className="card-h">
        <h3>{t('messages.thread', 'Conversation')}</h3>
        <Link to={patientPath} className="btn btn-ghost btn-sm">
          {t('messages.openRecord', 'Open patient record')}
        </Link>
      </div>
      <PageState loading={isLoading}>
        <div style={{ padding: 16, maxHeight: 320, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {messages.length === 0 && <p className="muted">{t('messages.empty', 'No messages yet.')}</p>}
          {messages.map((m) => (
            <div
              key={m.id}
              style={{
                alignSelf: m.mine ? 'flex-end' : 'flex-start',
                maxWidth: '85%',
                padding: '8px 12px',
                borderRadius: 10,
                background: m.mine ? 'var(--color-primary)' : 'var(--color-bg-soft)',
                color: m.mine ? '#fff' : 'inherit',
                fontSize: 13,
              }}
            >
              <div style={{ fontSize: 11, opacity: 0.75 }}>{m.senderName}</div>
              {m.body}
            </div>
          ))}
        </div>
        <div style={{ padding: '0 16px 16px', display: 'flex', gap: 8 }}>
          <input
            className="input"
            placeholder={t('messages.replyPlaceholder', 'Reply to patient…')}
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && reply.trim()) {
                void sendMessage.mutateAsync(reply.trim()).then(() => {
                  setReply('');
                  showToast('Message sent');
                });
              }
            }}
          />
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={!reply.trim() || sendMessage.isPending}
            onClick={() => {
              void sendMessage.mutateAsync(reply.trim()).then(() => {
                setReply('');
                showToast('Message sent');
              }).catch(() => showToast('Could not send'));
            }}
          >
            {t('messages.send', 'Send')}
          </button>
        </div>
      </PageState>
    </Card>
  );
}

function MessagesInboxContent({ portal }: { portal: Portal }) {
  const t = usePortalT();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const patientBase = portal === 'doctor' ? '/app/patients' : '/desk/patients';

  const { data: threads = [], isLoading, error, refetch } = useQuery({
    queryKey: ['messages-inbox'],
    queryFn: () => apiFetch<InboxThread[]>('/messages/inbox'),
    refetchInterval: 30_000,
  });

  const active = threads.find((th) => th.patientId === selectedId) ?? threads[0] ?? null;

  return (
    <>
      <PageHeader
        title={t('messages.title', 'Messages')}
        subtitle={t('messages.subtitle', 'Patient conversations across your clinic')}
      />
      <PageState loading={isLoading} error={error} onRetry={() => void refetch()}>
        <div className="grid-2" style={{ alignItems: 'start' }}>
          <Card>
            <div className="card-h">
              <h3>{t('messages.inbox', 'Inbox')}</h3>
              <Badge>{threads.length}</Badge>
            </div>
            {threads.length === 0 ? (
              <p className="muted" style={{ padding: 20 }}>{t('messages.noThreads', 'No patient messages yet.')}</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t('messages.patient', 'Patient')}</th>
                      <th>{t('messages.last', 'Last message')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {threads.map((th) => (
                      <tr
                        key={th.patientId}
                        onClick={() => setSelectedId(th.patientId)}
                        style={{ cursor: 'pointer', background: active?.patientId === th.patientId ? 'var(--color-bg-soft)' : undefined }}
                      >
                        <td>
                          <strong>{th.patientName}</strong>
                          <div className="muted" style={{ fontSize: 12 }}>{th.patientPhone}</div>
                        </td>
                        <td>
                          <div style={{ fontSize: 13 }}>{th.lastMessage.slice(0, 80)}{th.lastMessage.length > 80 ? '…' : ''}</div>
                          <div className="muted" style={{ fontSize: 11 }}>
                            {th.lastSenderName} · {new Date(th.lastAt).toLocaleString()}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
          {active ? (
            <ThreadPanel patientId={active.patientId} patientPath={`${patientBase}/${active.patientId}`} />
          ) : (
            <Card>
              <p className="muted" style={{ padding: 20 }}>{t('messages.selectThread', 'Select a patient thread to reply.')}</p>
            </Card>
          )}
        </div>
      </PageState>
    </>
  );
}

export function MessagesInboxPage({
  portal,
  Layout,
}: {
  portal: Portal;
  Layout: ComponentType<{ activePage: string; title: string; children: ReactNode }>;
}) {
  return (
    <Layout activePage="messages" title="Messages">
      <MessagesInboxContent portal={portal} />
    </Layout>
  );
}
