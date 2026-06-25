import { DEFAULT_DOSE, DEFAULT_DURATION, DEFAULT_TIMING } from './prescription-options';

export interface MedicineDefaults {
  dose: string;
  timing: string;
  duration: string;
}

const STORAGE_PREFIX = 'cc_med_defaults';

function storageKey(doctorUserId: string) {
  return `${STORAGE_PREFIX}:${doctorUserId}`;
}

function normalizeName(name: string) {
  return name.trim().toLowerCase();
}

const CLASS_DEFAULTS: Record<string, Partial<MedicineDefaults>> = {
  antibiotic: { dose: '1+0+1', duration: '7 days', timing: 'After meal' },
  analgesic: { dose: '1+0+0', duration: '5 days', timing: 'After meal' },
  antipyretic: { dose: '1+0+0', duration: '3 days', timing: 'After meal' },
  antihistamine: { dose: '0+0+1', duration: '7 days', timing: 'At bedtime' },
  antacid: { dose: '1+0+1', duration: '14 days', timing: 'Before meal' },
  antihypertensive: { dose: '1+0+0', duration: '30 days', timing: 'Empty stomach' },
  antidiabetic: { dose: '1+0+0', duration: '30 days', timing: 'Before meal' },
};

function inferClassDefaults(drugClass?: string): MedicineDefaults | null {
  if (!drugClass) return null;
  const key = drugClass.toLowerCase();
  const match = Object.entries(CLASS_DEFAULTS).find(([k]) => key.includes(k));
  if (!match) return null;
  const d = match[1];
  return {
    dose: d.dose ?? DEFAULT_DOSE,
    timing: d.timing ?? DEFAULT_TIMING,
    duration: d.duration ?? DEFAULT_DURATION,
  };
}

export function getMedicineDefaults(doctorUserId: string, medicineName: string, drugClass?: string): MedicineDefaults {
  if (!doctorUserId) {
    return inferClassDefaults(drugClass) ?? { dose: DEFAULT_DOSE, timing: DEFAULT_TIMING, duration: DEFAULT_DURATION };
  }
  try {
    const raw = localStorage.getItem(storageKey(doctorUserId));
    const map = raw ? (JSON.parse(raw) as Record<string, MedicineDefaults>) : {};
    const saved = map[normalizeName(medicineName)];
    if (saved) {
      return {
        dose: saved.dose || DEFAULT_DOSE,
        timing: saved.timing || DEFAULT_TIMING,
        duration: saved.duration || DEFAULT_DURATION,
      };
    }
  } catch {
    /* ignore */
  }
  return inferClassDefaults(drugClass) ?? { dose: DEFAULT_DOSE, timing: DEFAULT_TIMING, duration: DEFAULT_DURATION };
}

export function saveMedicineDefaults(
  doctorUserId: string,
  medicineName: string,
  defaults: Partial<MedicineDefaults>,
) {
  if (!doctorUserId || !medicineName.trim()) return;
  try {
    const key = storageKey(doctorUserId);
    const raw = localStorage.getItem(key);
    const map = raw ? (JSON.parse(raw) as Record<string, MedicineDefaults>) : {};
    const prev = map[normalizeName(medicineName)] ?? {
      dose: DEFAULT_DOSE,
      timing: DEFAULT_TIMING,
      duration: DEFAULT_DURATION,
    };
    map[normalizeName(medicineName)] = { ...prev, ...defaults };
    localStorage.setItem(key, JSON.stringify(map));
  } catch {
    /* ignore */
  }
}
