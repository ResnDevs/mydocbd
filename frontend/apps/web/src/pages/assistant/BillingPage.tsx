import { useState } from 'react';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { AssistantPortal } from '../../layouts/AssistantPortal';
import { PageState } from '../../components/PageState';
import { CashierShiftCard } from '../../components/CashierShiftCard';
import { InvoicesCard } from '../../components/InvoicesCard';
import { usePortalT } from '../../context/PortalI18nContext';
import { openHtmlReceipt } from '../../lib/openReceipt';
import { useDeskBilling, usePatients } from '../../hooks/clinical';

export default function BillingPage() {
  const t = usePortalT();
  const { showToast } = useToast();
  const { data, isLoading, error, refetch, create, markPaid } = useDeskBilling();
  const { data: patientData } = usePatients('', { limit: 500 });
  const patients = patientData?.items ?? [];
  const [showNew, setShowNew] = useState(false);
  const [patientId, setPatientId] = useState('');
  const [amount, setAmount] = useState('500');
  const [paid, setPaid] = useState(true);

  const submitInvoice = async () => {
    if (!patientId) {
      showToast('Select a patient');
      return;
    }
    const amountBdt = Number(amount);
    if (!amountBdt || amountBdt < 1) {
      showToast('Enter a valid amount');
      return;
    }
    try {
      await create.mutateAsync({ patientId, amountBdt, paid });
      setShowNew(false);
      setPatientId('');
      showToast('Invoice created');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not create invoice');
    }
  };

  const printReceipt = (inv: { id: string; appointmentId: string; patient: string; amount: string; status: string; date: string }) => {
    void openHtmlReceipt(`/desk/billing/${inv.appointmentId}/receipt`).catch(() => showToast('Could not open receipt'));
  };

  return (
    <AssistantPortal activePage="billing" title="Billing">
      <PageHeader
        title={t('billing.title', 'Billing & receipts')}
        subtitle={t('billing.subtitle', "Today's collections at your desk")}
        actions={
          <>
            <button
              type="button"
              className="btn btn-soft"
              onClick={() => void openHtmlReceipt('/desk/billing/day-end').catch(() => showToast('Could not open day-end report'))}
            >
              Day-end report
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setShowNew(true)}>
              + {t('billing.newInvoice', 'New invoice')}
            </button>
          </>
        }
      />
      <CashierShiftCard />
      <InvoicesCard />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        {data && (
          <>
            <div className="grid-3">
              <Card className="kpi"><div className="val tnum">{data.collectedDisplay}</div><div className="lbl">{t('billing.collectedToday', 'Collected today')}</div></Card>
              <Card className="kpi"><div className="val tnum">{data.invoiceCount}</div><div className="lbl">{t('billing.invoicesIssued', 'Invoices issued')}</div></Card>
              <Card className="kpi"><div className="val tnum">{data.pendingCount}</div><div className="lbl">{t('billing.pendingPayment', 'Pending payment')}</div></Card>
            </div>
            <Card>
              <div className="card-h"><h3>{t('billing.recentInvoices', 'Recent invoices')}</h3></div>
              {data.invoices.length === 0 ? (
                <p className="muted" style={{ padding: 20 }}>{t('billing.noInvoices', 'No invoices today — create one with + New invoice')}</p>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--color-border)', textAlign: 'left' }}>
                      <th style={{ padding: '12px 20px' }}>{t('common.colInvoice', 'Invoice')}</th>
                      <th>{t('common.colPatient', 'Patient')}</th>
                      <th>{t('common.colAmount', 'Amount')}</th>
                      <th>{t('common.colStatus', 'Status')}</th>
                      <th>{t('common.colDate', 'Date')}</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.invoices.map((inv) => (
                      <tr key={inv.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                        <td style={{ padding: '12px 20px', fontWeight: 600 }}>{inv.id}</td>
                        <td>{inv.patient}</td>
                        <td>{inv.amount}</td>
                        <td><Badge variant={inv.status === 'Paid' ? 'success' : 'yellow'}>{inv.status}</Badge></td>
                        <td className="muted">{inv.date}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {inv.status !== 'Paid' && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              disabled={markPaid.isPending}
                              onClick={() => void markPaid.mutateAsync(inv.appointmentId).then(() => showToast('Marked paid'))}
                            >
                              {t('common.markPaid', 'Mark paid')}
                            </button>
                          )}
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => printReceipt(inv)}>{t('common.receipt', 'Receipt / PDF')}</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
          </>
        )}
      </PageState>

      {showNew && (
        <div className="modal-overlay" role="presentation" onClick={() => setShowNew(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>{t('billing.newInvoice', 'New invoice')}</h3>
            <div className="auth-field">
              <label>{t('common.colPatient', 'Patient')}</label>
              <select className="input" value={patientId} onChange={(e) => setPatientId(e.target.value)}>
                <option value="">{t('common.selectPatient', 'Select patient…')}</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.id})</option>
                ))}
              </select>
            </div>
            <div className="auth-field">
              <label>Amount (BDT)</label>
              <input className="input" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <label style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
              <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} />
              {t('common.markPaidNow', 'Mark as paid now')}
            </label>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setShowNew(false)}>{t('common.cancel', 'Cancel')}</button>
              <button type="button" className="btn btn-primary" disabled={create.isPending} onClick={() => void submitInvoice()}>
                {t('common.createInvoice', 'Create invoice')}
              </button>
            </div>
          </div>
        </div>
      )}
    </AssistantPortal>
  );
}
