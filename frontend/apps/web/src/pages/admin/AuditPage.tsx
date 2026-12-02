import { Card, PageHeader } from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { OrgPortal } from '../../layouts/OrgPortal';
import { PageState } from '../../components/PageState';
import { usePortalT } from '../../context/PortalI18nContext';
import { useAuditLog } from '../../hooks/clinical';

function formatTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  if (diff < 3600000) return `${Math.max(1, Math.floor(diff / 60000))}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export default function AuditPage({ portal = 'admin' }: { portal?: 'admin' | 'org' }) {
  const t = usePortalT();
  const { data: auditEntries = [], isLoading, error, refetch } = useAuditLog(50);
  const Shell = portal === 'org' ? OrgPortal : AdminPortal;

  return (
    <Shell activePage="audit" title="Audit Log">
      <PageHeader title={t('audit.title', 'Audit log')} subtitle={t('audit.subtitle', 'All clinical and admin actions · 90-day retention')} />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        <Card>
          <div className="card-h">
            <h3>{t('audit.eventsTitle', 'Assistant & clinical events')}</h3>
          </div>
          {auditEntries.length === 0 ? (
            <p className="muted" style={{ padding: 20 }}>
              {t('audit.noEvents', 'No audit events yet')}
            </p>
          ) : (
            auditEntries.map((e) => (
              <div key={e.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 20px', borderBottom: '1px solid var(--color-border)' }}>
                <div
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: e.actorRole === 'assistant' ? 'var(--color-mint)' : 'var(--color-primary)',
                  }}
                />
                <div style={{ flex: 1, fontSize: 13.5 }}>
                  <b>{e.actorName}</b> {e.action}
                  {e.detail && (
                    <span className="muted" style={{ marginLeft: 6 }}>
                      · {e.detail}
                    </span>
                  )}
                </div>
                <span className="chip chip-sm">{e.actorRole}</span>
                <span className="muted" style={{ fontSize: 12 }}>
                  {formatTime(e.at)}
                </span>
              </div>
            ))
          )}
        </Card>
      </PageState>
    </Shell>
  );
}
