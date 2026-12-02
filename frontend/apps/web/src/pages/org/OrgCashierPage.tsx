import { PageHeader } from '@connected-care/ui';
import { OrgPortal } from '../../layouts/OrgPortal';
import { CashierShiftCard } from '../../components/CashierShiftCard';
import { InvoicesCard } from '../../components/InvoicesCard';

/** Hospital cashier & patient billing desk inside the Hospital Portal. */
export default function OrgCashierPage() {
  return (
    <OrgPortal activePage="cashier" title="Cashier & billing">
      <PageHeader
        title="Cashier & billing"
        subtitle="Cashier shifts, patient invoices, payments and credit notes"
      />
      <CashierShiftCard />
      <InvoicesCard />
    </OrgPortal>
  );
}
