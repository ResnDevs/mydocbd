import type { Notification, PortalRole } from '@connected-care/types';

type NotificationSeed = Omit<Notification, 'cat'> & {
  cat: Notification['cat'] | 'queue' | 'staff' | 'security' | 'rx';
};

function toNotification(seed: NotificationSeed, index: number): Notification {
  const catMap: Record<string, Notification['cat']> = {
    rx: 'report',
    queue: 'appt',
    staff: 'system',
    security: 'system',
  };
  return {
    ...seed,
    id: seed.id ?? `n-${index}`,
    cat: catMap[seed.cat] ?? (seed.cat as Notification['cat']),
  };
}

const doctorSeeds: NotificationSeed[] = [
  {
    id: 'doc-n1',
    cat: 'report',
    text: 'New <b>ECG + Troponin</b> uploaded for Md. Shahidul Islam',
    meta: '18 min ago · by reception',
    unread: true,
    href: '/app/patients/P-1042',
  },
  {
    id: 'doc-n2',
    cat: 'appt',
    text: '<b>Shirin Sultana</b> requested an appointment',
    meta: '2 hours ago · 12:15 PM slot',
    unread: true,
    href: '/app/appointments',
  },
  {
    id: 'doc-n3',
    cat: 'followup',
    text: '<b>4 follow-ups</b> are overdue this week',
    meta: 'Today · needs attention',
    unread: true,
    href: '/app/follow-ups',
  },
  {
    id: 'doc-n4',
    cat: 'report',
    text: 'Lipid Profile uploaded for Tanvir Hasan',
    meta: '1 hour ago',
    unread: false,
    href: '/app/patients/P-1101',
  },
  {
    id: 'doc-n5',
    cat: 'system',
    text: 'Your weekly patient summary is ready',
    meta: 'Yesterday',
    unread: false,
    href: '/app/analytics',
  },
];

const assistantSeeds: NotificationSeed[] = [
  {
    id: 'asst-n1',
    cat: 'appt',
    text: '<b>3 appointment requests</b> awaiting confirmation',
    meta: 'Today · from patient app',
    unread: true,
    href: '/desk/appointments',
  },
  {
    id: 'asst-n2',
    cat: 'queue',
    text: '<b>Tanvir Hasan</b> has arrived for his 10:00 visit',
    meta: '5 min ago · check in',
    unread: true,
    href: '/desk/queue',
  },
  {
    id: 'asst-n3',
    cat: 'report',
    text: 'Reminder: upload ECG for Md. Shahidul Islam',
    meta: 'Token A-12 · in consultation',
    unread: true,
    href: '/desk/upload',
  },
  {
    id: 'asst-n4',
    cat: 'billing',
    text: '2 invoices still pending payment',
    meta: 'Today · ৳2,200',
    unread: false,
    href: '/desk/billing',
  },
];

const adminSeeds: NotificationSeed[] = [
  {
    id: 'admin-n1',
    cat: 'staff',
    text: '<b>Dr. Farzana Kabir</b> accepted her invite',
    meta: 'Today · Agrabad branch',
    unread: true,
    href: '/admin/doctors',
  },
  {
    id: 'admin-n2',
    cat: 'security',
    text: 'Failed login attempt blocked',
    meta: 'Yesterday 21:03 · IP 45.66.x',
    unread: true,
    href: '/admin/audit',
  },
  {
    id: 'admin-n3',
    cat: 'billing',
    text: 'Monthly revenue crossed <b>৳40L</b>',
    meta: 'This month · ▲ 9%',
    unread: true,
    href: '/admin/billing',
  },
  {
    id: 'admin-n4',
    cat: 'staff',
    text: 'Dr. Sadia Karim logged in from a new device',
    meta: 'Yesterday',
    unread: false,
    href: '/admin/audit',
  },
];

function buildNotifications(seeds: NotificationSeed[]): Notification[] {
  return seeds.map((s, i) => toNotification(s, i));
}

/** Mutable notification stores per portal role. */
export const notificationsByRole: Record<PortalRole, Notification[]> = {
  doctor: buildNotifications(doctorSeeds),
  assistant: buildNotifications(assistantSeeds),
  admin: buildNotifications(adminSeeds),
  patient: [],
  backend: [],
  org: [],
  lab: [],
};

export function getNotifications(role: PortalRole): Notification[] {
  return notificationsByRole[role];
}

export function markAllNotificationsRead(role: PortalRole): void {
  notificationsByRole[role].forEach((n) => {
    n.unread = false;
  });
}

export function markNotificationRead(role: PortalRole, id: string): void {
  const item = notificationsByRole[role].find((n) => n.id === id);
  if (item) item.unread = false;
}

export function unreadCount(role: PortalRole): number {
  return notificationsByRole[role].filter((n) => n.unread).length;
}
