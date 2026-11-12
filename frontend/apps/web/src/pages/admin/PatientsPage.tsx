import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Badge, Card, PageHeader } from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { PageState } from '../../components/PageState';
import { DuplicatePatientsCard } from '../../components/DuplicatePatientsCard';
import { TablePagination } from '../../components/TablePagination';
import { usePortalT } from '../../context/PortalI18nContext';
import { usePatients } from '../../hooks/clinical';

export default function AdminPatientsPage() {
  const t = usePortalT();
  const [searchParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const { data, isLoading, error, refetch } = usePatients(q, { page: q ? 1 : page });
  const patients = data?.items ?? [];

  useEffect(() => {
    const qp = searchParams.get('q');
    if (qp) setQ(qp);
  }, [searchParams]);

  useEffect(() => {
    setPage(1);
  }, [q]);

  return (
    <AdminPortal activePage="patients" title="Patients">
      <PageHeader
        title={t('patients.title', 'Patients')}
        subtitle={t('admin.patientsSubtitle', 'Organization patient directory — view demographics and history')}
      />
      <input
        className="input bigsearch"
        placeholder={t('patients.searchPlaceholder', 'Search patients…')}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        style={{ marginBottom: 16, width: '100%' }}
      />
      <DuplicatePatientsCard />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()} empty={patients.length === 0} emptyTitle={t('patients.noPatientsFound', 'No patients found')}>
        <Card>
          <div className="card-h">
            <h3>{t('patients.directory', 'Patient directory')}</h3>
            <Badge>{data?.total ?? patients.length}</Badge>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t('common.colId', 'ID')}</th>
                  <th>{t('common.colName', 'Name')}</th>
                  <th>{t('common.colAgeSex', 'Age/Sex')}</th>
                  <th>{t('common.colBlood', 'Blood')}</th>
                  <th>{t('common.colPhone', 'Phone')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {patients.map((p) => (
                  <tr key={p.id}>
                    <td><code>{p.id}</code></td>
                    <td>{p.name}</td>
                    <td>{p.age}{p.sex}</td>
                    <td>{p.blood}</td>
                    <td>{p.phone}</td>
                    <td>
                      <Link to={`/admin/patients/${p.id}`} className="btn btn-soft btn-sm">{t('common.open', 'Open')}</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!q && data && (
            <TablePagination page={data.page} totalPages={data.totalPages} total={data.total} onPage={setPage} />
          )}
        </Card>
      </PageState>
    </AdminPortal>
  );
}
