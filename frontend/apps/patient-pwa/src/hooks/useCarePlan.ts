import { useEffect, useState } from 'react';
import { patientFetch, isPatientSession } from '@/lib/api';

export interface CarePlanMed {
  id: string;
  name: string;
  generic?: string | null;
  strength?: string | null;
  when: string;
  taken: boolean;
}

export interface CarePlan {
  diagnosis: string | null;
  clinicalNote: string | null;
  doctorName: string | null;
  issuedAt: string | null;
  shareToken: string | null;
  rulesToFollow: string[];
  lifestyleAdvice: string[];
  conditions: string[];
  allergies: string[];
  schedule: {
    morning: CarePlanMed[];
    afternoon: CarePlanMed[];
    evening: CarePlanMed[];
  };
}

const mockCarePlan: CarePlan = {
  diagnosis: 'Hypertension, Type 2 Diabetes',
  clinicalNote: null,
  doctorName: 'Dr. Rezaul Ahmed',
  issuedAt: '2026-03-12T00:00:00.000Z',
  shareToken: null,
  rulesToFollow: [
    'Low-salt diet',
    'Home blood pressure monitoring',
    '30-minute walk daily',
    'Take medicines after meals unless advised otherwise',
  ],
  lifestyleAdvice: ['Low-salt diet', 'Home blood pressure monitoring', '30-minute walk daily'],
  conditions: ['Hypertension', 'Type 2 Diabetes'],
  allergies: ['Penicillin'],
  schedule: {
    morning: [
      { id: 'm0', name: 'Amdocal', generic: 'Amlodipine', when: 'After breakfast', taken: true },
      { id: 'm1', name: 'Comet XR', generic: 'Metformin', when: 'After breakfast', taken: true },
    ],
    afternoon: [],
    evening: [
      { id: 'm2', name: 'Comet XR', generic: 'Metformin', when: 'After dinner', taken: false },
      { id: 'm3', name: 'Atova', generic: 'Atorvastatin', when: 'At bedtime', taken: false },
    ],
  },
};

export function useCarePlan() {
  const [carePlan, setCarePlan] = useState<CarePlan | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isPatientSession()) {
      setCarePlan(mockCarePlan);
      setLoading(false);
      return;
    }
    patientFetch<CarePlan>('/me/care-plan')
      .then(setCarePlan)
      .catch(() => setCarePlan(mockCarePlan))
      .finally(() => setLoading(false));
  }, []);

  return { carePlan: carePlan ?? mockCarePlan, loading };
}
