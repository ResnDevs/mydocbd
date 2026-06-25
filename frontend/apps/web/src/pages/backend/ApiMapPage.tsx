import { Card, PageHeader } from '@connected-care/ui';
import { BackendPortal } from '../../layouts/BackendPortal';
import { useApiMap } from './hooks';

export default function BackendApiMapPage() {
  const { data, isLoading } = useApiMap();

  return (
    <BackendPortal activePage="api-map" title="API map">
      <PageHeader title="API map" subtitle="Every backend endpoint — control surface reference" />
      {isLoading ? (
        <p className="muted">Loading…</p>
      ) : (
        <div className="grid-2">
          {data?.groups.map((g) => (
            <Card key={g.name}>
              <div className="card-h"><h3>{g.name}</h3></div>
              <ul style={{ margin: 0, padding: '12px 20px 20px', listStyle: 'none', display: 'grid', gap: 6 }}>
                {g.endpoints.map((ep) => (
                  <li key={ep} style={{ fontFamily: 'monospace', fontSize: 12, padding: '6px 10px', background: 'var(--color-surface)', borderRadius: 6, border: '1px solid var(--color-border)' }}>
                    {ep}
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}
    </BackendPortal>
  );
}
