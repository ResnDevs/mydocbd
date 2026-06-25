import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import { apiFetch } from '../lib/api';

type SubState = { active: boolean; status: string; planName: string | null; renewsAt: string | null; note: string | null };

/**
 * Blocks paid clinic features behind an active subscription. Doctors keep access
 * to the billing page so they can pay; assistants are told to contact their admin.
 * Patients never see this — it only wraps doctor/assistant portals.
 */
export function SubscriptionGate({
  children,
  billingPath,
}: {
  children: ReactNode;
  /** Route that stays reachable so the user can resolve billing (doctor only). */
  billingPath?: string;
}) {
  const location = useLocation();
  const { data, isLoading } = useQuery<SubState>({
    queryKey: ['subscription-status'],
    queryFn: () => apiFetch<SubState>('/subscription-status'),
    staleTime: 60_000,
  });

  // Until we know, render normally (avoid a paywall flash on every load).
  if (isLoading || !data || data.active) return <>{children}</>;
  // Let the user reach billing to fix it.
  if (billingPath && location.pathname.startsWith(billingPath)) return <>{children}</>;

  return (
    <div style={{ maxWidth: 520, margin: '8vh auto', padding: '0 20px', textAlign: 'center' }}>
      <div
        style={{
          width: 64,
          height: 64,
          borderRadius: 18,
          margin: '0 auto 18px',
          display: 'grid',
          placeItems: 'center',
          background: 'var(--tint-orange, #FFEDE3)',
          color: '#C2410C',
        }}
      >
        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="M3 10h18" />
        </svg>
      </div>
      <h2 style={{ marginBottom: 8 }}>Subscription inactive</h2>
      <p style={{ color: 'var(--color-muted)', lineHeight: 1.55, marginBottom: 6 }}>
        Your clinic subscription is <strong>{data.status}</strong>
        {data.planName ? ` (${data.planName})` : ''}. Paid features like issuing prescriptions, publishing
        appointment slots and the AI assistant are paused.
      </p>
      {data.note && (
        <p style={{ color: 'var(--color-muted)', fontSize: 13, marginBottom: 18 }}>
          Admin note: {data.note}
        </p>
      )}
      <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', marginTop: 14 }}>
        {billingPath ? (
          <Link to={billingPath} className="btn btn-primary">
            Go to billing &amp; pay
          </Link>
        ) : (
          <span className="btn btn-ghost" style={{ pointerEvents: 'none' }}>
            Contact your clinic administrator
          </span>
        )}
      </div>
    </div>
  );
}
