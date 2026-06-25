import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Card, PageHeader, useToast } from '@connected-care/ui';
import { BackendPortal } from '../../layouts/BackendPortal';
import { usePortalT } from '../../context/PortalI18nContext';
import { apiFetch } from '../../lib/api';

export default function BackendNotificationsPage() {
  const t = usePortalT();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [broadcastRole, setBroadcastRole] = useState<'all' | 'doctor' | 'assistant' | 'patient' | 'admin'>('all');
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const { data: items = [], isLoading } = useQuery({
    queryKey: ['backend-notif-list'],
    queryFn: () => apiFetch<Array<{ id: string; text: string; meta?: string; unread: boolean; cat: string }>>('/notifications'),
  });

  const markRead = useMutation({
    mutationFn: (id: string) => apiFetch(`/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['backend-notif-list'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });

  const markAllRead = useMutation({
    mutationFn: () => apiFetch('/notifications/read-all', { method: 'POST' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['backend-notif-list'] });
      showToast('All notifications marked read');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });

  const broadcast = useMutation({
    mutationFn: () =>
      apiFetch<{ sent: number }>('/platform/notifications/broadcast', {
        method: 'POST',
        body: JSON.stringify({ role: broadcastRole, title: broadcastTitle, message: broadcastMessage }),
      }),
    onSuccess: (res) => {
      setBroadcastTitle('');
      setBroadcastMessage('');
      showToast(`Broadcast sent to ${res.sent} users`);
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Broadcast failed — platform admin only'),
  });

  return (
    <BackendPortal activePage="notifications" title={t('notifications.title', 'Notifications')}>
      <PageHeader
        title={t('notifications.title', 'Notifications')}
        subtitle={t('notifications.subtitle', 'In-app alerts for staff and doctors')}
        actions={
          items.some((n) => n.unread) ? (
            <button type="button" className="btn btn-soft btn-sm" disabled={markAllRead.isPending} onClick={() => markAllRead.mutate()}>
              {t('notifications.markAllRead', 'Mark all read')}
            </button>
          ) : undefined
        }
      />
      <div style={{ marginBottom: 18 }}>
      <Card>
        <div className="card-h"><h3>{t('notifications.broadcast', 'Broadcast composer')}</h3></div>
        <div style={{ padding: '8px 20px 20px', display: 'grid', gap: 12, maxWidth: 560 }}>
          <p className="muted" style={{ fontSize: 13, margin: 0 }}>
            Send an in-app alert (+ push when configured) to all users or a specific role. Platform admin only.
          </p>
          <div className="auth-field">
            <label>{t('notifications.audience', 'Audience')}</label>
            <select className="input" value={broadcastRole} onChange={(e) => setBroadcastRole(e.target.value as typeof broadcastRole)}>
              <option value="all">All roles</option>
              <option value="doctor">Doctors</option>
              <option value="assistant">Assistants</option>
              <option value="patient">Patients</option>
              <option value="admin">Admins</option>
            </select>
          </div>
          <div className="auth-field">
            <label>Title</label>
            <input className="input" value={broadcastTitle} onChange={(e) => setBroadcastTitle(e.target.value)} placeholder="Clinic holiday hours" />
          </div>
          <div className="auth-field">
            <label>Message</label>
            <textarea className="input" rows={3} value={broadcastMessage} onChange={(e) => setBroadcastMessage(e.target.value)} placeholder="We are closed on Eid day." />
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            style={{ justifySelf: 'start' }}
            disabled={broadcast.isPending || !broadcastTitle.trim() || !broadcastMessage.trim()}
            onClick={() => broadcast.mutate()}
          >
            {t('notifications.sendBroadcast', 'Send broadcast')}
          </button>
        </div>
      </Card>
      </div>
      <Card>
        <div className="card-h"><h3>Inbox</h3></div>
        {isLoading ? (
          <p style={{ padding: 20 }}>Loading…</p>
        ) : (
          <div style={{ padding: '8px 20px 16px' }}>
            {items.map((n) => (
              <div key={n.id} style={{ padding: '12px 0', borderBottom: '1px solid var(--color-border)', opacity: n.unread ? 1 : 0.7, display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: n.unread ? 600 : 400 }}>{n.text}</div>
                  <div className="muted" style={{ fontSize: 12 }}>{n.cat} · {n.meta}</div>
                </div>
                {n.unread && (
                  <button type="button" className="btn btn-ghost btn-sm" disabled={markRead.isPending} onClick={() => markRead.mutate(n.id)}>
                    Mark read
                  </button>
                )}
              </div>
            ))}
            {items.length === 0 && <p className="muted">No notifications</p>}
          </div>
        )}
      </Card>
    </BackendPortal>
  );
}
