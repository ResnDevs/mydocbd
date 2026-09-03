import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Card, PageHeader, useToast } from '@connected-care/ui';
import { BackendPortal } from '../../layouts/BackendPortal';
import { apiFetch } from '../../lib/api';
import { useFeatureFlags } from './hooks';

const FLAG_DESCRIPTIONS: Record<string, string> = {
  patientAiChat: 'Patient portal AI health assistant (requires Anthropic API key)',
  teleconsult: 'Video appointments via Daily.co or Jitsi fallback',
  rxScan: 'Scan prescription QR / barcode from patient history',
  medicineReminders: 'SMS + push reminders for daily medicine doses',
  bilingualCms: 'Bengali (বাং) CMS content on public site and patient portal',
  queueWebSocket: 'Live queue updates via WebSocket in doctor/assistant portals',
  assistantInvites: 'Doctor can invite assistants via secure registration link',
  auditLog: 'Record admin actions in org audit log',
  crossClinicSharing: 'Patient record share codes for cross-clinic import',
  premiumAnalytics: 'Advanced clinic analytics & revenue charts (premium)',
  premiumMultiChamber: 'Allow doctors to run multiple chambers (premium)',
  premiumAiScribe: 'AI visit notes / scribe assist (premium)',
  premiumPrioritySupport: 'Priority support badge in doctor portal (premium)',
  forcePaywall: 'Hard-block prescribing when subscription is inactive',
  publicRegistration: 'Allow new doctor/clinic self-registration from marketing site',
};

const KNOWN_FLAGS = Object.keys(FLAG_DESCRIPTIONS);

export default function BackendFeatureFlagsPage() {
  const { data, isLoading } = useFeatureFlags();
  const [flags, setFlags] = useState<Record<string, boolean>>({});
  const { showToast } = useToast();
  const qc = useQueryClient();

  useEffect(() => {
    if (data?.flags) setFlags({ ...data.flags });
  }, [data]);

  const allKeys = [...new Set([...KNOWN_FLAGS, ...Object.keys(flags)])];

  const toggle = (key: string) => setFlags((f) => ({ ...f, [key]: !f[key] }));

  const save = async () => {
    try {
      await apiFetch('/admin/feature-flags', { method: 'PUT', body: JSON.stringify({ flags }) });
      qc.invalidateQueries({ queryKey: ['backend-feature-flags'] });
      showToast('Feature flags saved');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Save failed');
    }
  };

  return (
    <BackendPortal activePage="feature-flags" title="Feature flags">
      <PageHeader
        title="Feature flags"
        subtitle="Toggle platform capabilities per organization"
        actions={
          <button type="button" className="btn btn-primary btn-sm" onClick={save}>
            Save flags
          </button>
        }
      />
      <Card>
        <div className="card-h"><h3>Flags</h3></div>
        {isLoading ? (
          <p style={{ padding: 20 }}>Loading…</p>
        ) : (
          <div style={{ padding: 20, display: 'grid', gap: 12 }}>
            {allKeys.map((key) => (
              <label key={key} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer' }}>
                <input type="checkbox" checked={!!flags[key]} onChange={() => toggle(key)} style={{ marginTop: 4 }} />
                <span>
                  <span style={{ fontFamily: 'monospace', fontSize: 13, display: 'block' }}>{key}</span>
                  <span className="muted" style={{ fontSize: 12 }}>
                    {FLAG_DESCRIPTIONS[key] ?? 'Custom flag — no description'}
                  </span>
                </span>
              </label>
            ))}
          </div>
        )}
      </Card>
    </BackendPortal>
  );
}
