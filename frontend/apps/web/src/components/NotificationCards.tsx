import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, useToast } from '@connected-care/ui';
import { apiFetch } from '../lib/api';
import { useMyPermissions } from '../hooks/roles';

/**
 * The clinic's notifications on its settings page: whether a high NEWS2
 * escalation is also texted, and what the outbox did with each message --
 * sent, waiting to try again, or parked after five failures.
 */

const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function CriticalCalloutCard() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin-settings'], queryFn: () => apiFetch<{ settings: { critical?: { smsCallout?: boolean } } }>('/admin/settings') });
  const on = q.data?.settings.critical?.smsCallout === true;
  const save = useMutation({
    mutationFn: (next: boolean) => apiFetch('/admin/settings', { method: 'PUT', body: JSON.stringify({ settings: { critical: { smsCallout: next } } }) }),
    onSuccess: (_d, next) => {
      void qc.invalidateQueries({ queryKey: ['admin-settings'] });
      showToast(next ? 'High escalations will also be texted' : 'Escalation texts turned off');
    },
    onError: (e) => showToast(errorText(e, 'Save failed')),
  });
  return (
    <Card>
      <div className="card-h">
        <h3>Escalation SMS call-out</h3>
        <Badge variant={on ? 'success' : undefined}>{on ? 'on' : 'off'}</Badge>
      </div>
      <div style={{ padding: 20, display: 'grid', gap: 10 }}>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          When on, a high NEWS2 escalation and each unanswered repeat is also sent by SMS to the doctors told, as well as in the app. The text
          gives the ward and bed only, never the patient’s name. Each message is charged by your SMS provider.
        </p>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input type="checkbox" checked={on} disabled={q.isLoading || save.isPending} onChange={(e) => save.mutate(e.target.checked)} />
          Text high escalations
        </label>
      </div>
    </Card>
  );
}

type Message = {
  id: string;
  channel: string;
  recipient: string;
  kind: string;
  subject: string | null;
  status: 'pending' | 'sent' | 'parked';
  attempts: number;
  nextAttemptAt: string | null;
  sentAt: string | null;
  outcome: string | null;
  lastError: string | null;
  createdAt: string;
};

export function OutboxCard() {
  const { can } = useMyPermissions();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [status, setStatus] = useState<'' | 'pending' | 'sent' | 'parked'>('parked');
  const enabled = can('integration:administer');
  const q = useQuery({
    queryKey: ['outbox', status],
    queryFn: () => apiFetch<{ counts: Record<string, number>; messages: Message[] }>(`/notifications/outbox${status ? `?status=${status}` : ''}`),
    enabled,
  });
  const retry = useMutation({
    mutationFn: (id: string) => apiFetch<{ status: string }>(`/notifications/outbox/${id}/retry`, { method: 'POST', body: '{}' }),
    onSuccess: (r) => {
      showToast(r.status === 'sent' ? 'Sent' : 'Still failing; it will be tried again');
      void qc.invalidateQueries({ queryKey: ['outbox'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not retry')),
  });
  if (!enabled) return null;
  const counts = q.data?.counts ?? {};
  return (
    <Card style={{ gridColumn: '1 / -1' }}>
      <div className="card-h" style={{ flexWrap: 'wrap', gap: 8 }}>
        <h3>Messages sent</h3>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <Badge>{counts.sent ?? 0} sent</Badge>
          <Badge variant={counts.pending ? 'orange' : undefined}>{counts.pending ?? 0} waiting</Badge>
          <Badge variant={counts.parked ? 'danger' : undefined}>{counts.parked ?? 0} parked</Badge>
          <select className="input" style={{ width: 150 }} value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Show">
            <option value="parked">Parked</option>
            <option value="pending">Waiting</option>
            <option value="sent">Sent</option>
            <option value="">All</option>
          </select>
        </div>
      </div>
      <div style={{ padding: 12, display: 'grid', gap: 6, fontSize: 13 }}>
        <p className="muted" style={{ margin: 0 }}>
          A message that fails is tried again after 1, 5 and 30 minutes and 2 hours, then parked here. Retries run only when the scheduled job is called.
        </p>
        {q.data && q.data.messages.length === 0 ? <p className="muted">Nothing here</p> : null}
        {(q.data?.messages ?? []).map((m) => (
          <div key={m.id} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', padding: '6px 8px', border: '1px solid var(--color-border)', borderRadius: 8 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <Badge variant={m.status === 'parked' ? 'danger' : m.status === 'pending' ? 'orange' : 'success'}>{m.status === 'pending' ? 'waiting' : m.status}</Badge>
              <span>
                {m.channel} · {m.kind} · {m.recipient}
              </span>
              <span className="muted">
                {when(m.createdAt)} · {m.attempts} attempt{m.attempts === 1 ? '' : 's'}
                {m.nextAttemptAt ? ` · next ${when(m.nextAttemptAt)}` : ''}
                {m.outcome && m.status === 'sent' ? ` · ${m.outcome}` : ''}
              </span>
              {m.lastError && m.status !== 'sent' ? <span style={{ color: 'var(--color-danger, #c44)' }}>{m.lastError}</span> : null}
            </div>
            {m.status === 'parked' ? (
              <button type="button" className="btn btn-soft btn-sm" disabled={retry.isPending} onClick={() => retry.mutate(m.id)}>
                Try again
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </Card>
  );
}
