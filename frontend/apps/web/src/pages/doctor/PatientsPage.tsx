import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Badge, Card, PageHeader } from '@connected-care/ui';
import { DoctorPortal } from '../../layouts/DoctorPortal';
import { PageState } from '../../components/PageState';
import { TablePagination } from '../../components/TablePagination';
import { ImportSharedRecordModal } from '../../components/ImportSharedRecordModal';
import { usePortalT } from '../../context/PortalI18nContext';
import { downloadCsv } from '../../lib/csv';
import { usePatients } from '../../hooks/clinical';

export default function PatientsPage() {
  const t = usePortalT();
  const [searchParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [importOpen, setImportOpen] = useState(false);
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
    <DoctorPortal activePage="patients" title="Patients">
      <PageHeader
        title={t('patients.title', 'Patients')}
        subtitle={t('patients.subtitle', 'Search by name, ID, or phone')}
        actions={
          <>
            <Link to="/app/prescribe/new" className="btn btn-primary btn-sm">
              {t('prescription.walkInRx', 'Walk-in prescribe')}
            </Link>
            <button type="button" className="btn btn-soft btn-sm" onClick={() => setImportOpen(true)}>
              {t('patients.importShared', 'Import from another clinic')}
            </button>
            <button
              type="button"
              className="btn btn-soft btn-sm"
              disabled={patients.length === 0}
              onClick={() =>
                downloadCsv(
                  `patients-${new Date().toISOString().slice(0, 10)}.csv`,
                  ['ID', 'Name', 'Age', 'Sex', 'Blood', 'Phone'],
                  patients.map((p) => [p.id, p.name, p.age, p.sex, p.blood, p.phone]),
                )
              }
            >
              Export CSV
            </button>
          </>
        }
      />
      <ImportSharedRecordModal open={importOpen} onClose={() => setImportOpen(false)} />
      <input
        className="input bigsearch"
        placeholder={t('patients.searchPlaceholder', 'Search patients…')}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        style={{ marginBottom: 16, width: '100%' }}
      />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()} empty={patients.length === 0} emptyTitle={t('patients.noPatientsFound', 'No patients found')} emptyMessage={t('patients.noPatientsHint', 'Try a different search or register a patient at the desk.')}>
        <Card>
          <div className="card-h">
            <h3>{t('patients.directory', 'Patient directory')}</h3>
            <Badge>{data?.total ?? patients.length}</Badge>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr><th>{t('common.colId', 'ID')}</th><th>{t('common.colName', 'Name')}</th><th>{t('common.colAgeSex', 'Age/Sex')}</th><th>{t('common.colBlood', 'Blood')}</th><th>{t('common.colPhone', 'Phone')}</th><th /></tr>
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
                      <Link to={`/app/patients/${p.id}`} className="btn btn-soft btn-sm">{t('common.open', 'Open')}</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!q && data && (
            <TablePagination
              page={data.page}
              totalPages={data.totalPages}
              total={data.total}
              onPage={setPage}
            />
          )}
        </Card>
      </PageState>
    </DoctorPortal>
  );
}
