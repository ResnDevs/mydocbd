import { MedicalHistoryPage, type MedicalHistoryTab } from './MedicalHistoryPage';

interface HistoryPageProps {
  initialTab?: MedicalHistoryTab;
}

export function HistoryPage({ initialTab }: HistoryPageProps) {
  return <MedicalHistoryPage initialTab={initialTab} variant="mobile" />;
}

export type { MedicalHistoryTab };
