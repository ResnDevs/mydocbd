import type { FaqItem } from './portalFaqContent';

export function FaqList({ items }: { items: FaqItem[] }) {
  return (
    <div style={{ maxWidth: 720 }}>
      {items.map((f) => (
        <div key={f.q} className="card" style={{ marginBottom: 12 }}>
          <div style={{ padding: '18px 22px' }}>
            <h3 style={{ fontSize: 15, marginBottom: 8 }}>{f.q}</h3>
            <p style={{ fontSize: 13.5, color: 'var(--color-text)', margin: 0 }}>{f.a}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
