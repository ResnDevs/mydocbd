import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { OrgPortal } from '../../layouts/OrgPortal';
import { PageState } from '../../components/PageState';
import { usePortalT } from '../../context/PortalI18nContext';
import { TwoFactorCard } from '../../components/TwoFactorCard';
import { AccountSecurityCard } from '../../components/AccountSecurityCard';
import { apiFetch } from '../../lib/api';
import { CriticalCalloutCard, OutboxCard } from '../../components/NotificationCards';

type OrgData = {
  id: string;
  slug: string;
  name: string;
  supportPhone?: string | null;
  timezone: string;
  counts: { users: number; patients: number; chambers: number };
};

export default function SettingsPage({ portal = 'admin' }: { portal?: 'admin' | 'org' }) {
  const t = usePortalT();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [timezone, setTimezone] = useState('Asia/Dhaka');

  const { data: org, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-organization'],
    queryFn: () => apiFetch<OrgData>('/admin/organization'),
  });

  useEffect(() => {
    if (org) {
      setName(org.name);
      setPhone(org.supportPhone ?? '');
      setTimezone(org.timezone);
    }
  }, [org]);

  // The billing policy: both limits off until set. Blank means no limit.
  const [credit, setCredit] = useState('');
  const [discount, setDiscount] = useState('');
  const policy = useQuery({
    queryKey: ['admin-settings'],
    queryFn: () => apiFetch<{ settings: { billing?: { creditApprovalAboveBdt?: number | null; discountLimitPercent?: number | null } } }>('/admin/settings'),
  });
  useEffect(() => {
    const b = policy.data?.settings.billing;
    setCredit(b?.creditApprovalAboveBdt != null ? String(b.creditApprovalAboveBdt) : '');
    setDiscount(b?.discountLimitPercent != null ? String(b.discountLimitPercent) : '');
  }, [policy.data]);
  const whole = (v: string) => (v.trim() === '' ? null : Number(v.trim()));
  const policyValid = [credit, discount].every((v) => v.trim() === '' || /^\d+$/.test(v.trim())) && (whole(discount) ?? 0) <= 100;
  const savePolicy = useMutation({
    mutationFn: () =>
      apiFetch('/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ settings: { billing: { creditApprovalAboveBdt: whole(credit), discountLimitPercent: whole(discount) } } }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-settings'] });
      showToast('Billing policy saved');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Save failed'),
  });

  const save = useMutation({
    mutationFn: () =>
      apiFetch('/admin/organization', {
        method: 'PATCH',
        body: JSON.stringify({ name, supportPhone: phone, timezone }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-organization'] });
      showToast('Settings saved');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Save failed'),
  });

  const Shell = portal === 'org' ? OrgPortal : AdminPortal;

  return (
    <Shell activePage="settings" title={portal === 'org' ? 'Hospital settings' : 'Settings'}>
      <PageHeader
        title={portal === 'org' ? 'Hospital settings' : t('settings.title', 'Platform settings')}
        subtitle={org ? `${org.name} · ${portal === 'org' ? 'Hospital Portal' : 'Admin console'}` : portal === 'org' ? 'Hospital Portal' : 'Admin console'}
      />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        {org && (
          <div className="grid-2">
            <Card>
              <div className="card-h">
                <h3>{portal === 'org' ? 'Hospital profile' : t('common.clinicGroup', 'Clinic group')}</h3>
                <Badge>{org.slug}</Badge>
              </div>
              <div style={{ padding: 20 }}>
                <div className="auth-field">
                  <label>{portal === 'org' ? 'Hospital name' : t('common.orgName', 'Organization name')}</label>
                  <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <div className="auth-field">
                  <label>{t('common.supportPhone', 'Support phone')}</label>
                  <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>
                <div className="auth-field">
                  <label>{t('common.defaultTimezone', 'Default timezone')}</label>
                  <input className="input" value={timezone} onChange={(e) => setTimezone(e.target.value)} />
                </div>
                <button type="button" className="btn btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>
                  {save.isPending ? t('common.saving', 'Saving…') : t('settings.saveSettings', 'Save settings')}
                </button>
              </div>
            </Card>
            <Card>
              <div className="card-h"><h3>{t('common.orgStats', 'Organization stats')}</h3></div>
              <div style={{ padding: 20, display: 'grid', gap: 10, fontSize: 14 }}>
                <div>{t('common.users', 'Users')}: <strong>{org.counts.users}</strong></div>
                <div>{t('common.colPatient', 'Patients')}: <strong>{org.counts.patients}</strong></div>
                <div>{t('common.chambers', 'Chambers')}: <strong>{org.counts.chambers}</strong></div>
              </div>
            </Card>
            <Card>
              <div className="card-h"><h3>{t('common.dataExport', 'Data export')}</h3></div>
              <div style={{ padding: 20, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <a href="/api/v1/admin/export/patients.csv" className="btn btn-ghost btn-sm">{t('common.exportPatientsCsv', 'Export patients (CSV)')}</a>
                <a href="/api/v1/admin/export/prescriptions.csv" className="btn btn-ghost btn-sm">{t('common.exportPrescriptionsCsv', 'Export prescriptions (CSV)')}</a>
              </div>
            </Card>
            <Card>
              <div className="card-h"><h3>Billing policy</h3></div>
              <div style={{ padding: 20 }}>
                <p className="muted" style={{ marginTop: 0, fontSize: 13 }}>
                  Leave a box blank for no limit. A credit note above the amount waits until someone other than whoever asked for it
                  approves it. A discount above the share of the bill is given only by someone who may approve discounts.
                </p>
                <div className="auth-field">
                  <label htmlFor="credit-approval">Credit notes need approval above (৳)</label>
                  <input id="credit-approval" className="input" inputMode="numeric" placeholder="no limit" value={credit} onChange={(e) => setCredit(e.target.value)} />
                </div>
                <div className="auth-field">
                  <label htmlFor="discount-limit">Discounts need approval above (% of the bill)</label>
                  <input id="discount-limit" className="input" inputMode="numeric" placeholder="no limit" value={discount} onChange={(e) => setDiscount(e.target.value)} />
                </div>
                <button type="button" className="btn btn-primary" disabled={savePolicy.isPending || !policyValid} onClick={() => savePolicy.mutate()}>
                  {savePolicy.isPending ? t('common.saving', 'Saving…') : 'Save billing policy'}
                </button>
              </div>
            </Card>
            <CriticalCalloutCard />
            <TwoFactorCard />
            <AccountSecurityCard />
            <OutboxCard />
          </div>
        )}
      </PageState>
    </Shell>
  );
}
