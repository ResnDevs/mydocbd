import { useEffect, useState } from 'react';
import { Card, PageHeader } from '@connected-care/ui';
import { BloodPortalShell } from '../../../layouts/BloodPortalShell';
import { PageState } from '../../../components/PageState';
import { TablePagination } from '../../../components/TablePagination';
import { adminListContacts, type BloodContact } from '../../../lib/blood';

export default function BloodContactsPage() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: BloodContact[]; total: number; totalPages: number; page: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    adminListContacts({ page })
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e : new Error('Load failed')))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [page]);

  return (
    <BloodPortalShell activePage="blood-contacts" title="Contact submissions">
      <PageHeader title="Contact submissions" subtitle="Public Contact Us form messages from blood support pages" />
      <PageState loading={loading} error={error} onRetry={load} empty={!data?.items.length} emptyTitle="No submissions">
        <Card>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>From</th>
                  <th>Subject</th>
                  <th>Message</th>
                </tr>
              </thead>
              <tbody>
                {data?.items.map((c) => (
                  <tr key={c.id}>
                    <td>{c.createdAt.replace('T', ' ').slice(0, 16)}</td>
                    <td>
                      <strong>{c.name}</strong>
                      <br />
                      <small>
                        {c.mobile}
                        {c.email ? ` · ${c.email}` : ''}
                      </small>
                    </td>
                    <td>{c.subject}</td>
                    <td style={{ maxWidth: 360 }}>
                      {c.message.length > 120 && expanded !== c.id ? (
                        <>
                          {c.message.slice(0, 120)}…{' '}
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setExpanded(c.id)}>
                            Read more
                          </button>
                        </>
                      ) : (
                        <>
                          {c.message}
                          {c.message.length > 120 && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              style={{ marginLeft: 8 }}
                              onClick={() => setExpanded(null)}
                            >
                              Show less
                            </button>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data && <TablePagination page={data.page} totalPages={data.totalPages} total={data.total} onPage={setPage} />}
        </Card>
      </PageState>
    </BloodPortalShell>
  );
}
