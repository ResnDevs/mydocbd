import { Link } from 'react-router-dom';

const tour = [
  { step: 1, title: 'Assistant registers walk-in', desc: 'Fatima registers Md. Karim at Dhanmondi desk — dedupe check finds no duplicate.', href: '/desk/register' },
  { step: 2, title: 'Check-in & token', desc: 'Patient gets token A-19 and appears on the live queue.', href: '/desk/queue' },
  { step: 3, title: 'Doctor opens history', desc: 'Dr. Ahmed reviews unified timeline — 3 views of the same record.', href: '/app/patients/P-1042' },
  { step: 4, title: 'Write prescription', desc: 'Drug search, diagnosis tags, live preview — issue to patient app.', href: '/app/prescribe/P-1042' },
  { step: 5, title: 'Admin sees revenue', desc: 'Visit rolls up to clinic analytics and billing dashboard.', href: '/admin' },
];

export default function DemoPage() {
  return (
    <div style={{ minHeight: '100vh', background: 'var(--color-bg)', padding: '40px 24px' }}>
      <div style={{ maxWidth: 720, margin: '0 auto' }}>
        <Link to="/" className="btn btn-ghost btn-sm">← Home</Link>
        <h1 style={{ fontSize: 32, marginTop: 20 }}>Guided demo</h1>
        <p style={{ color: 'var(--color-muted)', marginBottom: 32 }}>Follow the end-to-end clinic loop — register → queue → history → prescription → admin.</p>
        {tour.map((t) => (
          <div key={t.step} className="card" style={{ marginBottom: 14, padding: '18px 22px', display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--tint-primary)', color: 'var(--color-primary)', display: 'grid', placeItems: 'center', fontWeight: 700 }}>{t.step}</div>
            <div style={{ flex: 1 }}><div style={{ fontWeight: 600 }}>{t.title}</div><div style={{ fontSize: 13, color: 'var(--color-muted)' }}>{t.desc}</div></div>
            <Link to={t.href} className="btn btn-primary btn-sm">Open</Link>
          </div>
        ))}
      </div>
    </div>
  );
}
