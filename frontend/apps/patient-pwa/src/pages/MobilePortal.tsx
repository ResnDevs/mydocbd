import { useState } from 'react';
import { PhoneShell, type MobileTab } from '@/components/PhoneShell';
import { HomePage } from './HomePage';
import { MedicinesPage } from './MedicinesPage';
import { HistoryPage, type MedicalHistoryTab } from './HistoryPage';
import { AppointmentsPage } from './AppointmentsPage';
import { ProfilePage } from './ProfilePage';
import { CarePlanPage } from './CarePlanPage';

export function MobilePortal({ embedded = false }: { embedded?: boolean }) {
  const [tab, setTab] = useState<MobileTab>('home');
  const [historyTab, setHistoryTab] = useState<MedicalHistoryTab>('prescriptions');
  const darkStatus = tab === 'home' || tab === 'profile';

  const openHistory = (subTab: MedicalHistoryTab) => {
    setHistoryTab(subTab);
    setTab('history');
  };

  const pages: Record<MobileTab, JSX.Element> = {
    home: <HomePage onTabChange={setTab} onOpenHistory={openHistory} />,
    careplan: <CarePlanPage />,
    medicines: <MedicinesPage />,
    history: <HistoryPage initialTab={historyTab} />,
    appointments: <AppointmentsPage />,
    profile: <ProfilePage />,
  };

  return (
    <PhoneShell tab={tab} onTabChange={setTab} darkStatus={darkStatus} embedded={embedded}>
      {pages[tab]}
    </PhoneShell>
  );
}
