import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { BackendPortal } from '../../layouts/BackendPortal';
import { apiFetch } from '../../lib/api';
import { useOrganization } from './hooks';

export default function BackendOrganizationPage() {
  const { data: org, isLoading } = useOrganization();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [timezone, setTimezone] = useState('Asia/Dhaka');

  useEffect(() => {
    if (org) {
      setName(org.name);
      setPhone(org.supportPhone ?? '');
      setTimezone(org.timezone);
    }
  }, [org]);

  const save = async () => {
    try {
      await apiFetch('/admin/organization', {
        method: 'PATCH',
        body: JSON.stringify({ name, supportPhone: phone, timezone }),
      });
      qc.invalidateQueries({ queryKey: ['backend-organization'] });
      showToast('Organization updated');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Save failed');
    }
  };

  return (
    <BackendPortal activePage="organization" title="Organization">
      <PageHeader title="Organization" subtitle="Clinic group profile · multi-tenant root" />
      {isLoading ? (
        <p className="muted">Loading…</p>
      ) : org ? (
        <div className="grid-2">
          <Card>
            <div className="card-h">
              <h3>{org.name}</h3>
              <Badge>{org.slug}</Badge>
            </div>
            <div style={{ padding: 20, display: 'grid', gap: 14 }}>
              <div className="auth-field">
                <label>Display name</label>
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="auth-field">
                <label>Support phone</label>
                <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
              <div className="auth-field">
                <label>Timezone</label>
                <input className="input" value={timezone} onChange={(e) => setTimezone(e.target.value)} />
              </div>
              <button type="button" className="btn btn-primary" onClick={save}>
                Save organization
              </button>
            </div>
          </Card>
          <Card>
            <div className="card-h"><h3>Counts</h3></div>
            <div style={{ padding: 20, display: 'grid', gap: 10, fontSize: 14 }}>
              <div>Users: <strong>{org.counts.users}</strong></div>
              <div>Patients: <strong>{org.counts.patients}</strong></div>
              <div>Chambers: <strong>{org.counts.chambers}</strong></div>
              <div className="muted" style={{ marginTop: 8 }}>Org ID: <code>{org.id}</code></div>
            </div>
          </Card>
        </div>
      ) : null}
    </BackendPortal>
  );
}
