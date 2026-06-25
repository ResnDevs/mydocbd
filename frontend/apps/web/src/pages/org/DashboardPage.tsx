import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { OrgPortal } from '../../layouts/OrgPortal';
import { PageState } from '../../components/PageState';
import { apiFetch, getApiToken } from '../../lib/api';
import { useAuthedImage } from '../../hooks/useAuthedImage';

type Overview = {
  org: { name: string; seatLimit: number; pricePerSeatBdt: number };
  activeDoctors: number;
  totalDoctors: number;
  totalPatients: number;
  monthlyTotalBdt: number;
  seatLimit: number;
  seatsLeft: number;
  pricePerSeatBdt: number;
  logoUrl?: string | null;
  subscription: { active: boolean; status: string; renewsAt: string | null; note: string | null };
};

function OrgLogoCard({ logoUrl, onUploaded }: { logoUrl?: string | null; onUploaded: () => void }) {
  const { showToast } = useToast();
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const src = useAuthedImage(logoUrl);

  const upload = async (file: File) => {
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const token = getApiToken();
      const res = await fetch('/api/v1/org/logo', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd,
      });
      if (!res.ok) throw new Error('Upload failed');
      showToast('Logo updated');
      onUploaded();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <div className="card-h"><h3>Clinic logo</h3></div>
      <div style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 16 }}>
        {src ? (
          <img src={src} alt="Clinic logo" style={{ width: 64, height: 64, objectFit: 'contain', borderRadius: 8, border: '1px solid var(--color-border)' }} />
        ) : (
          <div style={{ width: 64, height: 64, borderRadius: 8, border: '1px dashed var(--color-border)' }} />
        )}
        <div style={{ flex: 1, fontSize: 13, color: 'var(--color-muted)' }}>
          Shown on prescriptions your doctors issue inside this organization.
        </div>
        <input ref={ref} type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
        <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => ref.current?.click()}>
          {busy ? 'Uploading…' : src ? 'Change logo' : 'Upload logo'}
        </button>
      </div>
    </Card>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <Card>
      <div style={{ padding: '18px 20px' }}>
        <div style={{ fontSize: 12.5, color: 'var(--color-muted)', textTransform: 'uppercase', letterSpacing: 0.4 }}>{label}</div>
        <div style={{ fontSize: 28, fontWeight: 700, marginTop: 6 }}>{value}</div>
        {sub && <div style={{ fontSize: 12.5, color: 'var(--color-muted)', marginTop: 2 }}>{sub}</div>}
      </div>
    </Card>
  );
}

export default function OrgDashboardPage() {
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['org-overview'],
    queryFn: () => apiFetch<Overview>('/org/overview'),
  });

  return (
    <OrgPortal activePage="dashboard" title="Organization Dashboard">
      <PageHeader title={data?.org.name ?? 'Organization'} subtitle="Your clinic at a glance" />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        {data && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14, marginBottom: 18 }}>
              <Stat label="Active doctors" value={String(data.activeDoctors)} sub={`${data.seatsLeft} of ${data.seatLimit} seats left`} />
              <Stat label="Monthly bill" value={`৳${data.monthlyTotalBdt.toLocaleString()}`} sub={`৳${data.pricePerSeatBdt.toLocaleString()} × ${data.activeDoctors} doctors`} />
              <Stat label="Patients" value={String(data.totalPatients)} />
              <Stat label="Total doctors" value={String(data.totalDoctors)} sub="incl. suspended" />
            </div>
            <Card>
              <div className="card-h">
                <h3>Subscription</h3>
                <Badge variant={data.subscription.active ? 'success' : 'orange'}>{data.subscription.status}</Badge>
              </div>
              <div style={{ padding: '14px 20px', fontSize: 13.5, color: 'var(--color-muted)' }}>
                {data.subscription.active
                  ? 'Your organization is active — all doctors can practice and prescribe.'
                  : 'Subscription inactive — doctors cannot prescribe. Contact the platform administrator.'}
                {data.subscription.renewsAt && <div style={{ marginTop: 6 }}>Renews: {new Date(data.subscription.renewsAt).toLocaleDateString('en-GB')}</div>}
                {data.subscription.note && <div style={{ marginTop: 6 }}>Note: {data.subscription.note}</div>}
              </div>
            </Card>
            <div style={{ marginTop: 18 }}>
              <OrgLogoCard logoUrl={data.logoUrl} onUploaded={() => qc.invalidateQueries({ queryKey: ['org-overview'] })} />
            </div>
          </>
        )}
      </PageState>
    </OrgPortal>
  );
}
