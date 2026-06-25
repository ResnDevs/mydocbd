import { getPatientById, primaryPatientId } from '@connected-care/mock-data';

export const patient = getPatientById(primaryPatientId)!;

export type MedicineTime = 'morning' | 'noon' | 'night';

export interface Medicine {
  id: string;
  name: string;
  gen: string;
  genBn: string;
  time: MedicineTime;
  whenKey: string;
  color: [string, string];
}

export const medicines: Medicine[] = [
  {
    id: 'm0',
    name: 'Amdocal',
    gen: 'Amlodipine 10mg',
    genBn: 'অ্যামলোডিপিন ১০ মি.গ্রা.',
    time: 'morning',
    whenKey: 'meds.amdocal.when',
    color: ['var(--tint-blue)', '#2563A8'],
  },
  {
    id: 'm1',
    name: 'Comet XR',
    gen: 'Metformin 1000mg',
    genBn: 'মেটফরমিন ১০০০ মি.গ্রা.',
    time: 'morning',
    whenKey: 'meds.comet.whenMorning',
    color: ['var(--tint-mint)', '#3F7A68'],
  },
  {
    id: 'm2',
    name: 'Comet XR',
    gen: 'Metformin 1000mg',
    genBn: 'মেটফরমিন ১০০০ মি.গ্রা.',
    time: 'night',
    whenKey: 'meds.comet.whenNight',
    color: ['var(--tint-mint)', '#3F7A68'],
  },
  {
    id: 'm3',
    name: 'Atova',
    gen: 'Atorvastatin 20mg',
    genBn: 'অ্যাটোরভাস্ট্যাটিন ২০ মি.গ্রা.',
    time: 'night',
    whenKey: 'meds.atova.when',
    color: ['var(--tint-pink)', '#8a3556'],
  },
];

export type HistoryCategory = 'rx' | 'report' | 'appt' | 'scan';

export interface HistoryItem {
  id: string;
  cat: HistoryCategory;
  icon: string;
  color: [string, string];
  typeKey: string;
  titleKey: string;
  descKey: string;
  date: string;
}

export const historyItems: HistoryItem[] = [
  {
    id: 'h1',
    cat: 'rx',
    icon: 'rx',
    color: ['var(--tint-primary)', 'var(--color-primary)'],
    typeKey: 'history.types.prescription',
    titleKey: 'history.items.rx1Title',
    descKey: 'history.items.rx1Desc',
    date: '12 Mar 2026',
  },
  {
    id: 'h2',
    cat: 'report',
    icon: 'report',
    color: ['var(--tint-blue)', '#2563A8'],
    typeKey: 'history.types.report',
    titleKey: 'history.items.report1Title',
    descKey: 'history.items.report1Desc',
    date: '12 Mar 2026',
  },
  {
    id: 'h3',
    cat: 'appt',
    icon: 'appt',
    color: ['var(--tint-mint)', '#3F7A68'],
    typeKey: 'history.types.visit',
    titleKey: 'history.items.appt1Title',
    descKey: 'history.items.appt1Desc',
    date: '12 Mar 2026',
  },
  {
    id: 'h4',
    cat: 'scan',
    icon: 'scan',
    color: ['var(--tint-pink)', '#8a3556'],
    typeKey: 'history.types.scannedRx',
    titleKey: 'history.items.scan1Title',
    descKey: 'history.items.scan1Desc',
    date: '28 Jan 2026',
  },
  {
    id: 'h5',
    cat: 'rx',
    icon: 'rx',
    color: ['var(--tint-primary)', 'var(--color-primary)'],
    typeKey: 'history.types.prescription',
    titleKey: 'history.items.rx2Title',
    descKey: 'history.items.rx2Desc',
    date: '15 Dec 2025',
  },
];

export interface Doctor {
  id: string;
  name: string;
  specKey: string;
  chamber: string;
  days: string;
  fee: string;
  init: string;
  color: [string, string];
}

export const doctors: Doctor[] = [
  {
    id: 'd0',
    name: 'Dr. Rezaul Ahmed',
    specKey: 'doctors.rezaul.spec',
    chamber: 'Popular, Dhanmondi',
    days: 'Sat–Thu',
    fee: '৳ 1000',
    init: 'RA',
    color: ['#8CB9F3', '#252B60'],
  },
  {
    id: 'd1',
    name: 'Dr. Sadia Karim',
    specKey: 'doctors.sadia.spec',
    chamber: 'Labaid, Dhanmondi',
    days: 'Sun, Tue, Thu',
    fee: '৳ 1200',
    init: 'SK',
    color: ['#A6CCC1', '#3F7A68'],
  },
  {
    id: 'd2',
    name: 'Dr. Mahbub Hasan',
    specKey: 'doctors.mahbub.spec',
    chamber: 'Square, Panthapath',
    days: 'Mon–Fri',
    fee: '৳ 900',
    init: 'MH',
    color: ['#E6C3CC', '#8a3556'],
  },
];

export interface Alert {
  id: string;
  ic: string;
  color: [string, string];
  titleKey: string;
  detailKey: string;
  time: string;
}

export const alerts: Alert[] = [
  {
    id: 'a1',
    ic: 'pill',
    color: ['var(--tint-blue)', '#2563A8'],
    titleKey: 'alerts.medicineTime',
    detailKey: 'alerts.medicineDetail',
    time: 'now',
  },
  {
    id: 'a2',
    ic: 'appt',
    color: ['var(--tint-mint)', '#3F7A68'],
    titleKey: 'alerts.apptConfirmed',
    detailKey: 'alerts.apptDetail',
    time: '2h',
  },
  {
    id: 'a3',
    ic: 'report',
    color: ['var(--tint-yellow)', '#8A7515'],
    titleKey: 'alerts.newReport',
    detailKey: 'alerts.reportDetail',
    time: '1d',
  },
  {
    id: 'a4',
    ic: 'followup',
    color: ['var(--tint-orange)', '#C2410C'],
    titleKey: 'alerts.followup',
    detailKey: 'alerts.followupDetail',
    time: '1d',
  },
];

export const chatSuggestions = [
  { qKey: 'chat.qa.q1', aKey: 'chat.qa.a1', srcKey: 'chat.qa.src1' },
  { qKey: 'chat.qa.q2', aKey: 'chat.qa.a2', srcKey: 'chat.qa.src2' },
  { qKey: 'chat.qa.q3', aKey: 'chat.qa.a3', srcKey: 'chat.qa.src3' },
] as const;

export const bookSlots = ['10:00 AM', '10:30 AM', '11:00 AM', '12:00 PM', '5:00 PM', '6:30 PM'];
export const bookDates = ['Mon 02', 'Tue 03', 'Wed 04', 'Thu 05', 'Sat 07'];
