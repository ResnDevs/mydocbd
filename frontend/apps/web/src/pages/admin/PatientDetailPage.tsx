import { Link, useParams } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { Card, PageHeader } from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { PageState } from '../../components/PageState';
import { HistoryViewSwitcher } from '../../components/HistoryViews';
import { ClinicalNotesPanel } from '../../components/ClinicalNotesPanel';
import { usePortalT } from '../../context/PortalI18nContext';
import { usePatient, usePatientHistory } from '../../hooks/clinical';

export default function AdminPatientDetailPage() {
  const { id = '' } = useParams();
  const t = usePortalT();
  const { data: patient, isLoading: patientLoading, error: patientError } = usePatient(id);
  const { data: events = [], isLoading: historyLoading, error: historyError } = usePatientHistory(id);

  return (
    <AdminPortal activePage="patients" title={patient?.name ?? 'Patient'} breadcrumb={patient ? `Patients > ${patient.id}` : undefined}>
      <PageHeader
        title={patient?.name ?? 'Patient'}
        subtitle={patient ? `${patient.id} · ${patient.phone}` : ''}
        actions={
          <Link to="/admin/patients" className="btn btn-ghost btn-sm">
            <ChevronLeft size={16} /> {t('patientHistory.back', 'Back')}
          </Link>
        }
      />
      <PageState loading={patientLoading} error={patientError}>
        {patient && (
          <div className="grid-2" style={{ marginBottom: 18 }}>
            <Card>
              <div className="card-h"><h3>{t('profile.personalDetails', 'Demographics')}</h3></div>
              <div style={{ padding: 20, display: 'grid', gap: 8, fontSize: 14 }}>
                <div><span className="muted">Age / sex</span> · {patient.age} · {patient.sex}</div>
                <div><span className="muted">Blood</span> · {patient.blood}</div>
                <div><span className="muted">Phone</span> · {patient.phone}</div>
              </div>
            </Card>
          </div>
        )}
      </PageState>
      {patient ? (
        <div style={{ marginBottom: 18 }}>
          <ClinicalNotesPanel patientId={patient.id} />
        </div>
      ) : null}
      <PageState loading={historyLoading} error={historyError}>
        <HistoryViewSwitcher events={events as never[]} />
      </PageState>
    </AdminPortal>
  );
}
