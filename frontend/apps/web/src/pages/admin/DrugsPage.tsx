import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, PageHeader } from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { useDrugStats, useDrugs } from '../../hooks/clinical';

export default function AdminDrugsPage() {
  const [q, setQ] = useState('');
  const { data: drugs = [], isLoading } = useDrugs(q);
  const { data: stats } = useDrugStats();

  return (
    <AdminPortal activePage="drugs" title="Medicine catalog">
      <PageHeader
        title="Medicine catalog"
        subtitle="Search the Bangladesh national medicine database used by doctors and patients"
        actions={
          <Link to="/backend/drugs" className="btn btn-primary btn-sm">
            Manage catalog
          </Link>
        }
      />

      {stats && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 16 }}>
          <div style={{ padding: 16 }}>
            <Card>
              <div className="muted" style={{ fontSize: 12 }}>Medicines in catalog</div>
              <div style={{ fontSize: 24, fontWeight: 700 }}>{stats.globalCatalog.toLocaleString()}</div>
            </Card>
          </div>
          <div style={{ padding: 16 }}>
            <Card>
              <div className="muted" style={{ fontSize: 12 }}>Manufacturers</div>
              <div style={{ fontSize: 24, fontWeight: 700 }}>{stats.manufacturerCount}</div>
            </Card>
          </div>
        </div>
      )}

      <input
        className="input bigsearch"
        placeholder="Search brand, generic, or manufacturer…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        style={{ marginBottom: 16, width: '100%' }}
      />

      <Card>
        <div className="card-h"><h3>Results</h3></div>
        {isLoading ? (
          <p style={{ padding: 20 }}>Loading…</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr><th>Brand</th><th>Generic</th><th>Strength</th><th>Form</th><th>Manufacturer</th><th>Price</th></tr>
              </thead>
              <tbody>
                {drugs.map((d) => (
                  <tr key={d.id}>
                    <td><strong>{d.name}</strong></td>
                    <td>{d.generic}</td>
                    <td>{d.strength}</td>
                    <td>{d.form}</td>
                    <td>{d.manufacturer}</td>
                    <td>{d.priceBdt != null ? `৳${d.priceBdt}` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </AdminPortal>
  );
}
