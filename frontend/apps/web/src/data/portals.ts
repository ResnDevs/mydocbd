import type { LucideIcon } from 'lucide-react';
import { Building, Building2, Database, Smartphone, Stethoscope, UserPlus } from 'lucide-react';

export type PortalRoleKey = 'doctor' | 'assistant' | 'patient' | 'admin' | 'backend' | 'org';

/** The actual UserRole to send to /auth/login for each portal card. */
const portalLoginRole: Record<PortalRoleKey, string> = {
  doctor: 'doctor',
  assistant: 'assistant',
  patient: 'patient',
  admin: 'admin',
  backend: 'backend_admin',
  org: 'org_owner',
};

export interface PortalEntry {
  role: PortalRoleKey;
  title: string;
  desc: string;
  iconBg: string;
  iconColor: string;
  Icon: LucideIcon;
  feats: string[];
  cta: string;
}

/**
 * Seed-account credentials, appended to a card only in development.
 *
 * These accounts exist in production with the same password, and the cards
 * printed them on /portals in the production build -- including the clinic
 * administrator's, which can grant roles, and the platform owner's login
 * number. `import.meta.env.DEV` is replaced with `false` at build time, so the
 * whole expression, string literals included, is dropped from production.
 */
const devHint = (text: string) => (import.meta.env.DEV ? ` ${text}` : '');

/** Portal hub cards — matches design-reference/index.html */
export const portalEntries: PortalEntry[] = [
  {
    role: 'doctor',
    title: 'Doctor Portal',
    desc: 'Run a clinic day end-to-end — live queue, full patient timeline, and a fast prescription builder.',
    iconBg: 'rgba(140,185,243,.16)',
    iconColor: '#8CB9F3',
    Icon: Stethoscope,
    feats: [
      'Unified medical history (3 views)',
      'Prescription builder + drug search',
      'Queue, analytics, follow-ups',
    ],
    cta: 'Open portal',
  },
  {
    role: 'assistant',
    title: 'Assistant Portal',
    desc: `Front desk at /desk — register patients, set initial diagnosis, manage queue & appointments.${devHint('Demo: 01816552091 / demo1234')}`,
    iconBg: 'rgba(166,204,193,.18)',
    iconColor: '#A6CCC1',
    Icon: UserPlus,
    feats: [
      'Search-or-create registration',
      'Check-in & token assignment',
      'Report upload & request triage',
    ],
    cta: 'Open portal',
  },
  {
    role: 'patient',
    title: 'Patient Portal',
    desc: `Medicines, history, appointments with initial diagnosis.${devHint('Demo: 01710000005 / demo1234')}`,
    iconBg: 'rgba(230,195,204,.2)',
    iconColor: '#E6C3CC',
    Icon: Smartphone,
    feats: ['EN / বাংলা everywhere', 'Medicine reminders & adherence', 'AI assistant & Rx scanning'],
    cta: 'Open portal',
  },
  {
    role: 'org',
    title: 'Organization Portal',
    desc: `Clinic owners manage their doctors, seats, and per-doctor billing.${devHint('Demo: 01710000001 / demo1234')}`,
    iconBg: 'rgba(124,92,252,.16)',
    iconColor: '#7C5CFC',
    Icon: Building,
    feats: ['Add & manage doctors (seat cap)', '৳2,000 per doctor / month', 'Subscription & billing view'],
    cta: 'Open portal',
  },
  {
    role: 'admin',
    title: 'Admin Console',
    desc: `Clinic administration — doctors, staff and roles, patients and content for one clinic.${devHint('Demo: 01710000003 / demo1234')}`,
    iconBg: 'rgba(237,215,104,.18)',
    iconColor: '#EDD768',
    Icon: Building2,
    feats: ['Doctor, staff & role management', 'Content & support tools', 'No billing / owner powers'],
    cta: 'Open console',
  },
  {
    role: 'backend',
    title: 'Backend Console',
    desc: `Platform owner — full control: subscriptions, billing, plans, data reset/export.${devHint('Login: 01701077793')}`,
    iconBg: 'rgba(37,43,96,.12)',
    iconColor: '#252B60',
    Icon: Database,
    feats: ['Grant/revoke subscriptions', 'All organizations & doctors', 'CMS, gateways, audit, backups'],
    cta: 'Open backend',
  },
];

const portalHome: Record<PortalRoleKey, string> = {
  doctor: '/app/dashboard',
  assistant: '/desk',
  patient: '/patient/desktop',
  admin: '/admin',
  backend: '/backend',
  org: '/org',
};

/** Login URL that opens the right portal after sign-in (includes role hint for multi-account phones). */
export function portalLoginHref(role: PortalRoleKey, orgSlug?: string): string {
  if (role === 'patient') return '/patient/desktop';
  const next = portalHome[role];
  const params = new URLSearchParams({ next, role: portalLoginRole[role] });
  const org = orgSlug ?? (role === 'assistant' ? 'popular-diagnostics' : undefined);
  if (org) params.set('org', org);
  return `/login?${params.toString()}`;
}

export function portalHref(role: PortalRoleKey): string {
  return portalLoginHref(role);
}
