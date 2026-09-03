import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Card, PageHeader, useToast } from '@connected-care/ui';
import { OrgPortal } from '../../layouts/OrgPortal';
import { apiFetch } from '../../lib/api';

export default function OrgAnnouncementsPage() {
  const { showToast } = useToast();
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [audience, setAudience] = useState<'all' | 'doctor' | 'assistant' | 'patient' | 'admin'>('all');

  const send = useMutation({
    mutationFn: () =>
      apiFetch<{ sent: number }>('/org/announcements', {
        method: 'POST',
        body: JSON.stringify({ title, message, audience }),
      }),
    onSuccess: (res) => {
      showToast(`Announcement sent to ${res.sent} people`);
      setTitle('');
      setMessage('');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Send failed'),
  });

  return (
    <OrgPortal activePage="announcements" title="Announcements">
      <PageHeader title="Clinic announcements" subtitle="Notify doctors, assistants, and patients in your organization" />
      <Card>
        <div className="card-h">
          <h3>Compose</h3>
        </div>
        <div style={{ padding: 20, display: 'grid', gap: 12, maxWidth: 560 }}>
          <div className="auth-field">
            <label>Audience</label>
            <select className="input" value={audience} onChange={(e) => setAudience(e.target.value as typeof audience)}>
              <option value="all">Everyone in org</option>
              <option value="doctor">Doctors</option>
              <option value="assistant">Assistants</option>
              <option value="patient">Patients</option>
              <option value="admin">Clinic admins</option>
            </select>
          </div>
          <div className="auth-field">
            <label>Title</label>
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Eid holiday hours" />
          </div>
          <div className="auth-field">
            <label>Message</label>
            <textarea
              className="input"
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="We are closed Friday. Emergency line remains open."
            />
          </div>
          <button
            type="button"
            className="btn btn-primary"
            disabled={send.isPending || !title.trim() || !message.trim()}
            onClick={() => send.mutate()}
          >
            {send.isPending ? 'Sending…' : 'Send announcement'}
          </button>
        </div>
      </Card>
    </OrgPortal>
  );
}
