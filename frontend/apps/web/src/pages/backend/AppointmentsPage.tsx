import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { BackendPortal } from '../../layouts/BackendPortal';
import { TablePagination } from '../../components/TablePagination';
import { usePortalT } from '../../context/PortalI18nContext';
import { apiFetch } from '../../lib/api';
import { useAppointmentRequests, useAppointments } from './hooks';

export default function BackendAppointmentsPage() {
  const t = usePortalT();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const { data: apptData, isLoading } = useAppointments(page);
  const appts = apptData?.items ?? [];
  const { data: requests = [] } = useAppointmentRequests();

  const decide = async (id: string, approve: boolean) => {
    try {
      await apiFetch(`/appointments/requests/${id}/${approve ? 'approve' : 'decline'}`, { method: 'POST' });
      qc.invalidateQueries({ queryKey: ['backend-appt-requests'] });
      qc.invalidateQueries({ queryKey: ['backend-appointments'] });
      showToast(approve ? 'Approved' : 'Declined');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed');
    }
  };

  const cancelAppt = async (id: string) => {
    if (!window.confirm('Cancel this appointment?')) return;
    try {
      await apiFetch(`/appointments/${id}/cancel`, { method: 'POST' });
      qc.invalidateQueries({ queryKey: ['backend-appointments'] });
      showToast('Appointment cancelled');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed');
    }
  };

  const rescheduleAppt = async (id: string) => {
    const raw = window.prompt('New date & time (ISO format, e.g. 2026-06-10T14:30:00.000Z)');
    if (!raw) return;
    const slotAt = new Date(raw);
    if (Number.isNaN(slotAt.getTime())) {
      showToast('Invalid date');
      return;
    }
    try {
      await apiFetch(`/appointments/${id}/reschedule`, {
        method: 'POST',
        body: JSON.stringify({ slotAt: slotAt.toISOString() }),
      });
      qc.invalidateQueries({ queryKey: ['backend-appointments'] });
      showToast('Appointment rescheduled');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed');
    }
  };

  return (
    <BackendPortal activePage="appointments" title={t('appointments.title', 'Appointments')}>
      <PageHeader title={t('appointments.title', 'Appointments')} subtitle={t('appointments.subtitle', 'Confirmed schedule + pending requests from patient app')} />
      <div style={{ marginBottom: 18 }}>
      <Card>
        <div className="card-h">
          <h3>{t('common.pendingRequests', 'Pending requests')}</h3>
          <Badge>{requests.length}</Badge>
        </div>
        <div style={{ padding: '8px 20px 16px' }}>
          {(requests as Array<{ id: string; name: string; reason?: string; slot?: string; source?: string }>).map((r) => (
            <div key={r.id} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '12px 0', borderBottom: '1px solid var(--color-border)' }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600 }}>{r.name}</div>
                <div className="muted" style={{ fontSize: 12 }}>
                  {r.source === 'reschedule' && <Badge variant="orange">{t('common.reschedule', 'Reschedule')} · </Badge>}
                  {r.reason ?? 'No reason'} · {r.slot ?? 'TBD'}
                </div>
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => decide(r.id, true)}>{t('common.approve', 'Approve')}</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => decide(r.id, false)}>{t('common.decline', 'Decline')}</button>
            </div>
          ))}
          {requests.length === 0 && <p className="muted">No pending requests</p>}
        </div>
      </Card>
      </div>
      <Card>
        <div className="card-h"><h3>{t('common.schedule', 'Schedule')}</h3></div>
        {isLoading ? (
          <p style={{ padding: 20 }}>{t('common.loading', 'Loading…')}</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr><th>{t('common.colPatient', 'Patient')}</th><th>{t('common.colTime', 'Time')}</th><th>{t('common.colType', 'Type')}</th><th>{t('common.colStatus', 'Status')}</th><th /></tr>
              </thead>
              <tbody>
                {(appts as Array<{ id: string; name: string; time: string; type: string; status: string }>).map((a) => (
                  <tr key={a.id}>
                    <td>{a.name}</td>
                    <td>{new Date(a.time).toLocaleString()}</td>
                    <td>{a.type}</td>
                    <td><Badge>{a.status}</Badge></td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {a.status !== 'cancelled' && (
                        <>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => rescheduleAppt(a.id)}>{t('common.reschedule', 'Reschedule')}</button>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => cancelAppt(a.id)}>{t('common.cancel', 'Cancel')}</button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {apptData && (
          <TablePagination
            page={apptData.page}
            totalPages={apptData.totalPages}
            total={apptData.total}
            onPage={setPage}
          />
        )}
      </Card>
    </BackendPortal>
  );
}
