import type { KpiItem } from '@connected-care/types';

export interface StaffMember {
  name: string;
  email: string;
  role: 'Doctor' | 'Assistant' | 'Accountant' | 'Admin';
  branch: string;
  lastActive: string;
  active: boolean;
  avatarColors: [string, string];
}

export interface DoctorPerformance {
  name: string;
  specialty: string;
  branch: string;
  patientCount: number;
  initials: string;
  avatarGradient: string;
}

export interface RevenueByBranch {
  branch: string;
  amount: string;
  widthPercent: number;
  color: string;
}

export interface AuditActivity {
  actor: string;
  action: string;
  timeAgo: string;
  iconBg: string;
  iconColor: string;
}

export interface AdminDashboard {
  title: string;
  subtitle: string;
  kpis: KpiItem[];
  revenueByBranch: RevenueByBranch[];
  topDoctors: DoctorPerformance[];
  recentActivity: AuditActivity[];
}

export const adminDashboard: AdminDashboard = {
  title: 'Clinic overview',
  subtitle: 'Popular Diagnostics Group · 3 branches · Dhaka & Chittagong',
  kpis: [
    {
      value: '3,184',
      label: 'Patients seen',
      trend: '▲ 14% vs last month',
      trendUp: true,
      iconBg: 'var(--tint-blue)',
      iconColor: '#2563A8',
    },
    {
      value: '2,941',
      label: 'Prescriptions',
      trend: '▲ 11%',
      trendUp: true,
      iconBg: 'var(--tint-mint)',
      iconColor: '#3F7A68',
    },
    {
      value: '৳ 41.2L',
      label: 'Revenue (month)',
      trend: '▲ 9%',
      trendUp: true,
      iconBg: 'var(--tint-yellow)',
      iconColor: '#8A7515',
    },
    {
      value: '1,920',
      label: 'Patient app installs',
      trend: '▲ 23%',
      trendUp: true,
      iconBg: 'var(--tint-pink)',
      iconColor: '#8a3556',
    },
  ],
  revenueByBranch: [
    { branch: 'Dhanmondi, Dhaka', amount: '৳ 22.1L', widthPercent: 90, color: 'var(--color-primary)' },
    { branch: 'Uttara, Dhaka', amount: '৳ 12.4L', widthPercent: 55, color: 'var(--color-blue)' },
    { branch: 'Agrabad, Chittagong', amount: '৳ 6.7L', widthPercent: 30, color: 'var(--color-mint)' },
  ],
  topDoctors: [
    {
      name: 'Dr. Rezaul Ahmed',
      specialty: 'Cardiology',
      branch: 'Dhanmondi',
      patientCount: 486,
      initials: 'RA',
      avatarGradient: 'linear-gradient(135deg,#8CB9F3,#252B60)',
    },
    {
      name: 'Dr. Sadia Karim',
      specialty: 'Endocrinology',
      branch: 'Dhanmondi',
      patientCount: 412,
      initials: 'SK',
      avatarGradient: 'linear-gradient(135deg,#A6CCC1,#3F7A68)',
    },
    {
      name: 'Dr. Mahbub Hasan',
      specialty: 'Medicine',
      branch: 'Uttara',
      patientCount: 388,
      initials: 'MH',
      avatarGradient: 'linear-gradient(135deg,#E6C3CC,#8a3556)',
    },
    {
      name: 'Dr. Farzana Kabir',
      specialty: 'Gynaecology',
      branch: 'Agrabad',
      patientCount: 301,
      initials: 'FK',
      avatarGradient: 'linear-gradient(135deg,#EDD768,#8A7515)',
    },
  ],
  recentActivity: [
    {
      actor: 'Nusrat Ara',
      action: 'registered a new patient',
      timeAgo: '2m ago',
      iconBg: 'var(--tint-mint)',
      iconColor: '#3F7A68',
    },
    {
      actor: 'Dr. Ahmed',
      action: 'issued a prescription',
      timeAgo: '8m ago',
      iconBg: 'var(--tint-blue)',
      iconColor: '#2563A8',
    },
    {
      actor: 'Admin',
      action: 'updated chamber hours',
      timeAgo: '1h ago',
      iconBg: 'var(--tint-yellow)',
      iconColor: '#8A7515',
    },
    {
      actor: 'Reception',
      action: 'uploaded 3 reports',
      timeAgo: '2h ago',
      iconBg: 'var(--tint-pink)',
      iconColor: '#8a3556',
    },
    {
      actor: 'Dr. Farzana Kabir',
      action: 'joined the clinic',
      timeAgo: 'Yesterday',
      iconBg: 'var(--tint-primary)',
      iconColor: 'var(--color-primary)',
    },
  ],
};

export const staffMembers: StaffMember[] = [
  {
    name: 'Dr. Rezaul Ahmed',
    email: 'rezaul.ahmed@clinic.bd',
    role: 'Doctor',
    branch: 'Dhanmondi',
    lastActive: '2m ago',
    active: true,
    avatarColors: ['#8CB9F3', '#252B60'],
  },
  {
    name: 'Dr. Sadia Karim',
    email: 'sadia.karim@clinic.bd',
    role: 'Doctor',
    branch: 'Dhanmondi',
    lastActive: '1h ago',
    active: true,
    avatarColors: ['#A6CCC1', '#3F7A68'],
  },
  {
    name: 'Nusrat Ara',
    email: 'nusrat.ara@clinic.bd',
    role: 'Assistant',
    branch: 'Dhanmondi',
    lastActive: 'just now',
    active: true,
    avatarColors: ['#E6C3CC', '#8a3556'],
  },
  {
    name: 'Tania Sultana',
    email: 'tania.s@clinic.bd',
    role: 'Assistant',
    branch: 'Uttara',
    lastActive: '18m ago',
    active: true,
    avatarColors: ['#EDD768', '#8A7515'],
  },
  {
    name: 'Kamrul Islam',
    email: 'kamrul.i@clinic.bd',
    role: 'Accountant',
    branch: 'All',
    lastActive: 'Yesterday',
    active: true,
    avatarColors: ['#8CB9F3', '#2563A8'],
  },
  {
    name: 'Mahfuz Rahman',
    email: 'mahfuz.r@clinic.bd',
    role: 'Admin',
    branch: 'All',
    lastActive: 'now',
    active: true,
    avatarColors: ['#EDD768', '#8A7515'],
  },
  {
    name: 'Dr. Farzana Kabir',
    email: 'farzana.k@clinic.bd',
    role: 'Doctor',
    branch: 'Agrabad',
    lastActive: '3d ago',
    active: false,
    avatarColors: ['#A6CCC1', '#2C5749'],
  },
  {
    name: 'Rina Akter',
    email: 'rina.akter@clinic.bd',
    role: 'Assistant',
    branch: 'Agrabad',
    lastActive: '2d ago',
    active: true,
    avatarColors: ['#E6C3CC', '#8a3556'],
  },
];
