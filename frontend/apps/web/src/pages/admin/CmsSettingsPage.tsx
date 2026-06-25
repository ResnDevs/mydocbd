import { useEffect, useState } from 'react';
import { Card, PageHeader, useToast } from '@connected-care/ui';
import { BackendPortal } from '../../layouts/BackendPortal';
import { apiFetch } from '../../lib/api';

type Settings = {
  org?: { name?: string; supportPhone?: string; timezone?: string };
  queue?: { tokenPrefix?: string; defaultConsultMinutes?: number };
  compliance?: { requireStaffOtp?: boolean; auditClinicalAccess?: boolean; bmdcRxFormat?: boolean };
};

type Flags = Record<string, boolean>;

export default function CmsSettingsPage() {
  const { showToast } = useToast();
  const [settings, setSettings] = useState<Settings>({});
  const [flags, setFlags] = useState<Flags>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiFetch<{ settings: Settings }>('/admin/settings').catch(() => ({ settings: {} })),
      apiFetch<{ flags: Flags }>('/admin/feature-flags').catch(() => ({ flags: {} })),
    ])
      .then(([s, f]) => {
        setSettings(s.settings ?? {});
        setFlags((f.flags as Flags) ?? {});
      })
      .finally(() => setLoading(false));
  }, []);

  const save = async () => {
    try {
      await apiFetch('/admin/settings', { method: 'PUT', body: JSON.stringify({ settings }) });
      await apiFetch('/admin/feature-flags', { method: 'PUT', body: JSON.stringify({ flags }) });
      showToast('Settings saved');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Save failed — log in as admin');
    }
  };

  if (loading) {
    return (
      <BackendPortal activePage="cms-settings" title="Settings">
        <PageHeader title="Platform settings" />
        <p className="text-muted">Loading…</p>
      </BackendPortal>
    );
  }

  return (
    <BackendPortal activePage="cms-settings" title="Settings" breadcrumb="CMS > Settings">
      <PageHeader title="Platform settings" subtitle="Structured config — not free-text CMS" />
      <div className="grid-2">
        <Card>
          <div className="card-h"><h3>Clinic group</h3></div>
          <div style={{ padding: 20 }}>
            <div className="auth-field">
              <label>Organization name</label>
              <input
                className="input"
                value={settings.org?.name ?? ''}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, org: { ...s.org, name: e.target.value } }))
                }
              />
            </div>
            <div className="auth-field">
              <label>Support phone</label>
              <input
                className="input"
                value={settings.org?.supportPhone ?? ''}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, org: { ...s.org, supportPhone: e.target.value } }))
                }
              />
            </div>
            <div className="auth-field">
              <label>Timezone</label>
              <input
                className="input"
                value={settings.org?.timezone ?? 'Asia/Dhaka'}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, org: { ...s.org, timezone: e.target.value } }))
                }
              />
            </div>
          </div>
        </Card>

        <Card>
          <div className="card-h"><h3>Queue &amp; compliance</h3></div>
          <div style={{ padding: 20 }}>
            <div className="auth-field">
              <label>Token prefix</label>
              <input
                className="input"
                value={settings.queue?.tokenPrefix ?? 'A-'}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, queue: { ...s.queue, tokenPrefix: e.target.value } }))
                }
              />
            </div>
            <div className="auth-field">
              <label>Default consult (minutes)</label>
              <input
                className="input"
                type="number"
                value={settings.queue?.defaultConsultMinutes ?? 15}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    queue: { ...s.queue, defaultConsultMinutes: Number(e.target.value) },
                  }))
                }
              />
            </div>
            <label style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
              <input
                type="checkbox"
                checked={settings.compliance?.requireStaffOtp ?? false}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    compliance: { ...s.compliance, requireStaffOtp: e.target.checked },
                  }))
                }
              />
              Require OTP for staff logins
            </label>
            <label style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
              <input
                type="checkbox"
                checked={settings.compliance?.auditClinicalAccess ?? false}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    compliance: { ...s.compliance, auditClinicalAccess: e.target.checked },
                  }))
                }
              />
              Audit clinical access
            </label>
            <label style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
              <input
                type="checkbox"
                checked={settings.compliance?.bmdcRxFormat ?? false}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    compliance: { ...s.compliance, bmdcRxFormat: e.target.checked },
                  }))
                }
              />
              BMDC prescription format
            </label>
          </div>
        </Card>

        <Card>
          <div className="card-h"><h3>Feature flags</h3></div>
          <div style={{ padding: 20 }}>
            {['teleconsult', 'aiChat', 'patientPwa'].map((flag) => (
              <label key={flag} style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
                <input
                  type="checkbox"
                  checked={flags[flag] ?? false}
                  onChange={(e) => setFlags((f) => ({ ...f, [flag]: e.target.checked }))}
                />
                {flag}
              </label>
            ))}
          </div>
        </Card>
      </div>
      <button type="button" className="btn btn-primary" style={{ marginTop: 16 }} onClick={save}>
        Save all settings
      </button>
    </BackendPortal>
  );
}
