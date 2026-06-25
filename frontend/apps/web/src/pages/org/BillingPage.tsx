import { useQuery } from '@tanstack/react-query';
import { Badge, Card, PageHeader } from '@connected-care/ui';
import { OrgPortal } from '../../layouts/OrgPortal';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';

type Billing = {
  activeDoctors: number;
  pricePerSeatBdt: number;
  monthlyTotalBdt: number;
  seatLimit: number;
  seatsLeft: number;
  subscription: { active: boolean; status: string; renewsAt: string | null; note: string | null };
};

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 20px', borderBottom: '1px solid var(--color-border)' }}>
      <span style={{ color: 'var(--color-muted)' }}>{label}</span>
      <span style={{ fontWeight: 600 }}>{value}</span>
    </div>
  );
}

export default function OrgBillingPage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['org-billing'],
    queryFn: () => apiFetch<Billing>('/org/billing'),
  });

  return (
    <OrgPortal activePage="billing" title="Billing">
      <PageHeader title="Billing" subtitle="Per-doctor seat billing" />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        {data && (
          <Card>
            <div className="card-h">
              <h3>Monthly invoice estimate</h3>
              <Badge variant={data.subscription.active ? 'success' : 'orange'}>{data.subscription.status}</Badge>
            </div>
            <Row label="Active doctor seats" value={String(data.activeDoctors)} />
            <Row label="Price per seat" value={`৳${data.pricePerSeatBdt.toLocaleString()} / month`} />
            <Row label="Seat limit" value={`${data.seatLimit} (${data.seatsLeft} left)`} />
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '16px 20px', fontSize: 18, fontWeight: 700 }}>
              <span>Total / month</span>
              <span>৳{data.monthlyTotalBdt.toLocaleString()}</span>
            </div>
            {!data.subscription.active && (
              <div style={{ padding: '0 20px 18px', fontSize: 13, color: 'var(--color-danger, #c0392b)' }}>
                Subscription inactive — your doctors cannot prescribe. Contact the platform administrator to reactivate.
              </div>
            )}
          </Card>
        )}
      </PageState>
    </OrgPortal>
  );
}
