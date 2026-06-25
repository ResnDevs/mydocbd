import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from './ToastContext';
import { patientFetch, isPatientSession } from '../lib/api';

interface Medicine {
  id: string;
  name: string;
  generic?: string;
  strength?: string;
  form?: string;
  manufacturer?: string;
  priceBdt?: number | null;
  drugClass?: string | null;
  timeOfDay: string;
  when: string;
  taken: boolean;
}

interface MedicineContextValue {
  medicines: Medicine[];
  loading: boolean;
  taken: Record<string, boolean>;
  toggleTaken: (id: string) => void;
  takenCount: number;
}

const MedicineContext = createContext<MedicineContextValue | null>(null);

export function MedicineProvider({ children }: { children: ReactNode }) {
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [loading, setLoading] = useState(true);
  const { showToast } = useToast();
  const { t } = useTranslation();

  useEffect(() => {
    if (!isPatientSession()) {
      setLoading(false);
      return;
    }
    patientFetch<Medicine[]>('/me/medicines')
      .then(setMedicines)
      .catch(() => setMedicines([]))
      .finally(() => setLoading(false));
  }, []);

  const toggleTaken = useCallback(
    async (id: string) => {
      const med = medicines.find((m) => m.id === id);
      if (!med || med.taken) return;
      try {
        await patientFetch(`/me/medicines/${id}/taken`, { method: 'POST' });
        setMedicines((prev) => prev.map((m) => (m.id === id ? { ...m, taken: true } : m)));
        showToast(t('medicines.markedTaken'));
      } catch {
        showToast('Could not update medicine');
      }
    },
    [medicines, showToast, t],
  );

  const takenCount = medicines.filter((m) => m.taken).length;
  const taken = Object.fromEntries(medicines.map((m) => [m.id, m.taken]));

  return (
    <MedicineContext.Provider value={{ medicines, loading, taken, toggleTaken, takenCount }}>
      {children}
    </MedicineContext.Provider>
  );
}

export function useMedicines() {
  const ctx = useContext(MedicineContext);
  if (!ctx) throw new Error('useMedicines must be used within MedicineProvider');
  return ctx;
}
