import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, PageHeader, useToast } from '@connected-care/ui';
import { TwoFactorCard } from '../../components/TwoFactorCard';
import { AssistantPortal } from '../../layouts/AssistantPortal';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';
import { useAssistantLinks } from '../../hooks/clinical';

export default function SettingsPage() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const { data: links = [], isLoading: linksLoading } = useAssistantLinks();
  const { data: context, isLoading: ctxLoading, error, refetch } = useQuery({
    queryKey: ['assistant-context'],
    queryFn: () =>
      apiFetch<{ doctorId: string; chamberId: string; permissions: string[] }>('/assistants/context'),
  });

  const [doctorId, setDoctorId] = useState('');
  const [chamberId, setChamberId] = useState('');
  const [printToken, setPrintToken] = useState(true);
  const [smsReminders, setSmsReminders] = useState(true);

  useEffect(() => {
    if (context) {
      setDoctorId(context.doctorId);
      setChamberId(context.chamberId);
    } else if (links[0]) {
      setDoctorId(links[0].doctor.id);
      setChamberId(links[0].chambers[0]?.id ?? '');
    }
  }, [context, links]);

  const { data: prefs } = useQuery({
    queryKey: ['assistant-prefs'],
    queryFn: () => apiFetch<{ printToken: boolean; smsReminders: boolean }>('/assistants/prefs'),
  });

  useEffect(() => {
    if (prefs) {
      setPrintToken(prefs.printToken);
      setSmsReminders(prefs.smsReminders);
    }
  }, [prefs]);

  const save = useMutation({
    mutationFn: async () => {
      await apiFetch('/assistants/context', {
        method: 'PUT',
        body: JSON.stringify({ doctorId, chamberId }),
      });
      await apiFetch('/assistants/prefs', {
        method: 'PUT',
        body: JSON.stringify({ printToken, smsReminders }),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['assistant-context'] });
      qc.invalidateQueries({ queryKey: ['assistant-prefs'] });
      showToast('Settings saved');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not save'),
  });

  const activeLink = links.find((l) => l.doctor.id === doctorId);
  const chambers = activeLink?.chambers ?? [];

  return (
    <AssistantPortal activePage="settings" title="Settings">
      <PageHeader title="Settings" subtitle="Reception desk preferences" />
      <PageState loading={linksLoading || ctxLoading} error={error} onRetry={() => refetch()}>
        <div className="card" style={{ maxWidth: 560 }}>
          <div style={{ padding: 20 }}>
            <div className="auth-field">
              <label>Assigned doctor</label>
              <select className="input" value={doctorId} onChange={(e) => { setDoctorId(e.target.value); setChamberId(''); }}>
                <option value="">Select doctor…</option>
                {links.map((l) => (
                  <option key={l.doctor.id} value={l.doctor.id}>{l.doctor.name} · {l.doctor.spec}</option>
                ))}
              </select>
            </div>
            <div className="auth-field">
              <label>Default chamber</label>
              <select className="input" value={chamberId} onChange={(e) => setChamberId(e.target.value)}>
                <option value="">Select chamber…</option>
                {chambers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <label style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
              <input type="checkbox" checked={printToken} onChange={(e) => setPrintToken(e.target.checked)} />
              Print token on check-in
            </label>
            <label style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
              <input type="checkbox" checked={smsReminders} onChange={(e) => setSmsReminders(e.target.checked)} />
              SMS appointment reminders
            </label>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!doctorId || !chamberId || save.isPending}
              onClick={() => save.mutate()}
            >
              Save
            </button>
          </div>
        </div>
        <div style={{ marginTop: 20, maxWidth: 560 }}>
          <TwoFactorCard />
        </div>
      </PageState>
    </AssistantPortal>
  );
}
